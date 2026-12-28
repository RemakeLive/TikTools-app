import { alertTarget, captionProject, firstProject, webProject } from './stage-target.ts';
import { browserActions, actionTranslations, actionLabel, supportedBrowserAction } from './browser-actions.ts';
import { canRun, providers, type Extensions } from './inference-plugins.ts';
import { validModerationRule } from './browser-action-ids.ts';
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
import { parseProfileCatalog, type LibraryCatalog } from '@/entities/rule-template/model/library-contracts.ts';
import { isHostedTrigger, unsupportedHostedFields } from './triggers.ts';
import type { CloudRecord } from './api/backend-client.ts';

export interface HostedRules {
  profiles: Pick<LibraryCatalog, 'activeId' | 'packs'>;
  actions: LiveAction[];
  events: LiveEvent[];
  variables: Record<string, RuntimeVariable>;
  rates: Record<string, number>;
  stage: boolean;
}

export const rulesId = 'automations';
// v1 clients run every record they read. They must reject profile-scoped graphs.
export const rulesSchema = 'automation/v2';
const unscopedSchema = 'automation/v1';

export function emptyProfiles(): HostedRules['profiles'] {
  return { activeId: 'default', packs: [] };
}

/** The default profile owns unassigned records. An event can use only its own profile's actions. */
export function checkOwnership({ actions, events, profiles }: HostedRules): void {
  const actionOwner = new Map<string, string>();
  const eventOwner = new Map<string, string>();
  const invalid = (): never => { throw new ControlCallError('invalid_params', 'Invalid profile membership.'); };
  if (profiles.packs.length > 32 || new Set(actions.map(a => a.id)).size !== actions.length ||
    new Set(events.map(e => e.id)).size !== events.length) invalid();
  for (const pack of profiles.packs) {
    for (const id of pack.actionIds) {
      if (!actions.some(a => a.id === id) || actionOwner.has(id)) invalid();
      actionOwner.set(id, pack.id);
    }
    for (const id of pack.eventIds) {
      if (!events.some(e => e.id === id) || eventOwner.has(id)) invalid();
      eventOwner.set(id, pack.id);
    }
  }
  for (const event of events) {
    if (!validModerationRule(event, actions)) invalid();
    if (event.actionIds.some(id => !actions.some(a => a.id === id) || actionOwner.get(id) !== eventOwner.get(event.id))) invalid();
  }
}

export function activeRules(data: HostedRules): HostedRules {
  const { packs, activeId } = data.profiles;
  if (!packs.length) return data;
  return {
    ...data,
    actions: data.actions.filter(a => (packs.find(p => p.actionIds.includes(a.id))?.id ?? 'default') === activeId),
    events: data.events.filter(e => (packs.find(p => p.eventIds.includes(e.id))?.id ?? 'default') === activeId),
  };
}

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
  if (supportedBrowserAction(row)) return true;
  const { message, text, document } = row.config;
  if (row.typeId === logType.id) return typeof message === 'string' && Object.keys(row.config).length === 1;
  return row.typeId === overlayAction && typeof text === 'string' && typeof document === 'string' && document.length <= 64 &&
    (webProject.test(alertTarget(document)) || captionProject.test(document)) && Object.keys(row.config).length === 2;
}

export function needsStage(action: LiveAction): boolean {
  return action.typeId === overlayAction && !captionProject.test(String(action.config.document));
}

export interface HostedExtensions extends Extensions {
  overlays?(): { id: string; pluginId: string; name: string }[];
}

export function hasDestination(action: LiveAction, stage: boolean, extensions?: HostedExtensions) {
  if (action.typeId !== overlayAction) return true;
  const id = alertTarget(String(action.config.document));
  if (needsStage(action) && !stage) return false;
  return extensions?.overlays?.().some(target => target.id === id) ?? needsStage(action);
}

export function supportedEvent(row: unknown): row is LiveEvent {
  return isLiveEvent(row) && isHostedTrigger(row.trigger) && row.filters.length <= 12
    && (row.anyOf?.length ?? 0) <= 4 && !row.anyOf?.some(group => !group.length || group.length > 12)
    && !unsupportedHostedFields(row).length;
}

export function readRules(record?: CloudRecord): HostedRules {
  if (!record) return { profiles: emptyProfiles(), actions: [], events: [], variables: {}, rates: { ...initialRates }, stage: false };
  const raw = record.document.workspace;
  const legacy = record.document.schema === unscopedSchema;
  if (record.id !== rulesId || (!legacy && record.document.schema !== rulesSchema) || !isPlainRecord(raw)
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
  // Only pre-profile documents may omit the catalog. Never flatten an incomplete v2 graph.
  const { activeId, packs } = parseProfileCatalog(legacy && raw.profiles === undefined ? emptyProfiles() : raw.profiles);
  const rules = { profiles: { activeId, packs }, actions: raw.actions, events: raw.events, variables: publicVariables(raw.variables), rates, stage: raw.stage };
  checkOwnership(rules);
  return rules;
}

export function hostedSnapshot({ actions, events, stage }: HostedRules, extensions?: HostedExtensions): BehaviorSnapshot {
  const targets = extensions?.overlays?.();
  const owner = targets?.find(item => item.id === firstProject) ?? targets?.[0];
  const available = targets ? !!owner : stage;
  const snapshot: BehaviorSnapshot = {
    // Older text fields also accepted the explicit ID of the first project.
    // Present its one selectable alias without rewriting the stored document.
    actions: actions.map(action => action.typeId === overlayAction && action.config.document === firstProject
      ? { ...action, config: { ...action.config, document: 'main' } } : action),
    events, plugins: [], actionTypes: [logType, ...browserActions.filter(type => canRun(type.id, extensions))],
    translations: actionTranslations(available ? translations : undefined),
  };
  for (const plugin of providers) {
    const type = snapshot.actionTypes.find(action => action.id === plugin.webAction);
    if (!type) continue;
    snapshot.plugins.push({
      available: true, installed: true, enabled: true, running: true,
      descriptor: {
        id: plugin.id, name: { default: plugin.name, i18key: '' }, version: plugin.version,
        description: type.description ?? type.title, dependency: { default: '', i18key: '' },
        permissions: [], actionTypeIds: [type.id], eventTypeIds: [],
      },
    });
  }
  if (!available) return snapshot;
  const id = owner?.pluginId ?? pluginId;
  const options = targets?.map(item => ({
    value: item.id === firstProject ? 'main' : item.id,
    label: { default: item.id, i18key: '' },
  }));
  const types = actionTypes.filter(item => item.id === overlayAction).map((item): ActionTypeDefinition => ({
    ...item, source: { kind: 'plugin', pluginId: id },
    title: actionLabel('showAlert'), description: actionLabel('overlayHelp'),
    // The saved cloud scene owns its duration.
    fields: item.fields.filter(field => ['text', 'document'].includes(field.key)).map(field =>
      field.key === 'document' && options?.length
        ? { ...field, kind: 'select', options, value: owner?.id === firstProject ? 'main' : owner?.id ?? field.value }
        : { ...field, kind: 'text' }),
  }));
  snapshot.actionTypes.push(...types);
  snapshot.plugins.push({
    available: true, installed: true, enabled: true, running: true,
    descriptor: {
      id, name: { default: [...new Set(targets?.map(target => target.name))].join(' / ') || stageManifest.name, i18key: '' },
      version: id === pluginId ? stageManifest.version : '1',
      description: { default: stageManifest.description, i18key: '' }, dependency: { default: '', i18key: '' },
      permissions: [], actionTypeIds: types.map(item => item.id), eventTypeIds: [],
    },
  });
  return snapshot;
}
