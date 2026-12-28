import { alertTarget, webProject } from './stage-target.ts';
import { isHostedVariableKey, isHostedVariableValue, HOSTED_VARIABLE_LIMIT } from './variable-limits.ts';
import type { BehaviorSnapshot, LiveAction, LiveEvent, ActionTypeDefinition } from '@automation/behavior/types.ts';
import { logType } from '@automation/behavior/log-type.ts';
import { actionTypes, pluginId, stageManifest, translations } from '@tiktools/stage-alerts';
import { overlayAction } from '@tiktools/overlay-sdk';
import { ControlCallError } from '@/shared/api/control-client.ts';
import { isLiveAction, isLiveEvent } from '@/shared/api/host-message.ts';
import { isPlainRecord } from '@/shared/api/control-wire.ts';
import { isRuntimeVariable, type RuntimeVariable } from '@/entities/runtime-global/lib/runtime-variable.ts';
import { initialRates } from './activity.ts';
import { isHostedTrigger, unsupportedHostedFields } from './triggers.ts';
import type { CloudRecord } from './api/backend-client.ts';

export interface HostedRules {
  actions: LiveAction[];
  events: LiveEvent[];
  variables: Record<string, RuntimeVariable>;
  rates: Record<string, number>;
  stage: boolean;
}

export const rulesId = 'automations';
export const rulesSchema = 'automation/v1';

export function publicVariables(input: unknown): Record<string, RuntimeVariable> {
  if (!isPlainRecord(input) || Object.keys(input).length > HOSTED_VARIABLE_LIMIT) throw new ControlCallError('invalid_params', 'Invalid web variables.');
  const variables: Record<string, RuntimeVariable> = {};
  for (const [key, variable] of Object.entries(input)) {
    if (!isHostedVariableKey(key)
      || !isRuntimeVariable(variable) || !isHostedVariableValue(variable) || Object.keys(variable).some(field => !['type', 'value'].includes(field))) {
      throw new ControlCallError('invalid_params', 'Only public variables are supported.');
    }
    variables[key] = structuredClone(variable);
  }
  return variables;
}

export function supportedAction(row: unknown): row is LiveAction {
  if (!isLiveAction(row)) return false;
  const { message, text, document } = row.config;
  if (row.typeId === logType.id) return typeof message === 'string' && Object.keys(row.config).length === 1;
  return row.typeId === overlayAction && typeof text === 'string' && typeof document === 'string' && document.length <= 64 &&
    webProject.test(alertTarget(document)) && Object.keys(row.config).length === 2;
}

export function supportedEvent(row: unknown): row is LiveEvent {
  return isLiveEvent(row) && isHostedTrigger(row.trigger) && row.filters.length <= 12
    && (row.anyOf?.length ?? 0) <= 4 && !row.anyOf?.some(group => !group.length || group.length > 12)
    && !unsupportedHostedFields(row).length;
}

export function readRules(record?: CloudRecord): HostedRules {
  if (!record) return { actions: [], events: [], variables: {}, rates: { ...initialRates }, stage: false };
  const raw = record.document.workspace;
  if (record.id !== rulesId || record.document.schema !== rulesSchema || !isPlainRecord(raw)
    || !Array.isArray(raw.actions) || !raw.actions.every(supportedAction)
    || !Array.isArray(raw.events) || !raw.events.every(supportedEvent)
    || !isPlainRecord(raw.rates) || typeof raw.stage !== 'boolean') {
    throw new ControlCallError('protocol', 'Unsupported automation document.');
  }
  const rates: Record<string, number> = {};
  for (const key of Object.keys(initialRates)) {
    const rate = raw.rates[key];
    if (typeof rate !== 'number' || !Number.isSafeInteger(rate) || rate < 0 || rate > 10000) {
      throw new ControlCallError('protocol', 'Invalid point rate.');
    }
    rates[key] = rate;
  }
  return { actions: raw.actions, events: raw.events, variables: publicVariables(raw.variables), rates, stage: raw.stage };
}

export function hostedSnapshot({ actions, events, stage }: HostedRules): BehaviorSnapshot {
  const snapshot: BehaviorSnapshot = { actions, events, plugins: [], actionTypes: [logType], translations: {} };
  if (!stage) return snapshot;
  const types = actionTypes.filter(item => item.id === overlayAction).map((item): ActionTypeDefinition => ({
    ...item, source: { kind: 'plugin', pluginId },
    // The saved cloud scene owns its duration.
    fields: item.fields.filter(field => ['text', 'document'].includes(field.key)).map(field => ({ ...field, kind: 'text' })),
  }));
  snapshot.actionTypes.push(...types);
  snapshot.translations = translations;
  snapshot.plugins.push({
    available: true, installed: true, enabled: true, running: true,
    descriptor: {
      id: pluginId, name: { default: stageManifest.name, i18key: '' }, version: stageManifest.version,
      description: { default: stageManifest.description, i18key: '' }, dependency: { default: '', i18key: '' },
      permissions: [], actionTypeIds: types.map(item => item.id), eventTypeIds: [],
    },
  });
  return snapshot;
}
