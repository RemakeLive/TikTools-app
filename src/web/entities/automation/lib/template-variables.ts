import { contributionFieldsForTrigger, isAutocompletePluginAvailable } from '../../../../automation/autocomplete-registry.ts';
import { fieldsForEventType, pluginEventTypes, registryEntryFor, registryEventTypes } from '../../../../automation/event-registry.ts';
import type { SchemaSuggestion } from '@/shared/ui/schema-form/lib/schema-suggestion.ts';
import { i18n } from '@/shared/i18n/i18n.ts';
import { normalizeLocale } from '@/shared/i18n/supported-locales.ts';
import type { Localized } from '../../../../shared/localized.ts';

// The app only previews non-identifying counters, even when a host can supply strings.
export interface TemplateVariable extends SchemaSuggestion {
  example?: number | boolean;
  sample?: number | boolean;
}

export type VariableScope = 'all' | 'identity' | 'text' | 'file';

// Only non-identifying counters from the host's bounded test snapshots may be previewed.
const PREVIEW_FIELDS = new Set(['event.data.repeatCount', 'event.data.diamondCount', 'event.data.repeatEnd', 'event.data.likeCount']);

function counter(data: unknown, path: string) {
  if (!data || typeof data !== 'object' || !PREVIEW_FIELDS.has(path)) return;
  const name = path.slice('event.data.'.length);
  if (!Object.hasOwn(data, name)) return;
  const value: unknown = Reflect.get(data, name);
  if (typeof value === 'boolean' || (typeof value === 'number' && Number.isFinite(value))) return value;
}

const IDENTITY_KEYS = /^(uniqueid|userid|nickname|username|roomid|creator|user)$/;
const TEXT_KEYS = /^(comment|message|text|nickname|giftname|action|reason|currencyname|name)$/;
const FILE_KEYS = /(?:path|file|sound|audio|url|uri|asset|link|endpoint|webhook)/;

export function variableScopeFor(fieldName: string): VariableScope {
  const key = fieldName.toLowerCase();
  if (key.includes('url') || key.includes('link') || key.includes('endpoint') || key.includes('webhook')) return 'all';
  if (key.includes('uniqueid') || key.includes('viewer') || key.includes('user') || key === 'key' || key === 'type') return 'identity';
  if (key.includes('file') || key.includes('sound') || key.includes('audio')) return 'file';
  if (key.includes('comment') || key.includes('message') || key.includes('text')) return 'text';
  return 'all';
}

function inScope(path: string, scope: VariableScope): boolean {
  if (scope === 'all') return true;
  const leaf = path.split('.').pop()?.toLowerCase() ?? '';
  if (scope === 'identity') return IDENTITY_KEYS.test(leaf);
  if (scope === 'text') return TEXT_KEYS.test(leaf);
  return FILE_KEYS.test(leaf);
}

export function templateVariables(options: {
  trigger?: string;
  triggers?: readonly string[];
  globalTypes?: Readonly<Record<string, string>>;
  /** A live test snapshot already limited to this action and its single trigger. */
  liveData?: unknown;
  scope: VariableScope;
  locale: string;
  globals?: Readonly<Record<string, string>>;
  /** `match.*` paths published by the event's conditions. */
  captures?: readonly string[];
}): TemplateVariable[] {
  const locale = normalizeLocale(options.locale) ?? 'en';
  const label = (field: { label: Localized }) => {
    const { i18key, default: fallback } = field.label;
    return i18key && i18n.global.te(i18key, locale) ? i18n.global.t(i18key, {}, { locale }) : fallback;
  };
  const triggers = options.trigger ? [options.trigger] : options.triggers;
  const owners = new Map(pluginEventTypes().map(event => [event.type, event.source]));
  const seen = new Set<string>();
  const variables: TemplateVariable[] = [];
  const push = (variable: TemplateVariable): void => {
    // The editor caps the popup after matching the prefix. Never truncate the registry here.
    if (seen.has(variable.value)) return;
    seen.add(variable.value);
    variables.push(variable);
  };
  const scoped = Boolean(triggers?.length);
  for (const trigger of new Set(scoped ? triggers : registryEventTypes())) {
    const owner = owners.get(trigger);
    if (owner?.kind === 'plugin' && !isAutocompletePluginAvailable(owner.pluginId)) continue;
    for (const field of fieldsForEventType(trigger)) {
      if (field.path.includes('.0.') || !inScope(field.path, options.scope) || seen.has(field.path)) continue;
      const variable = { value: field.path, label: label(field), detail: field.path, type: field.kind };
      if (!owner && triggers?.length === 1 && PREVIEW_FIELDS.has(field.path)) {
        const sample = counter(options.liveData, field.path);
        const example = counter(registryEntryFor(trigger)?.sampleEvent.data, field.path);
        push({ ...variable, sample, sampleAllowed: sample !== undefined, example });
      } else push(variable);
    }
    if (scoped) addContributions(trigger);
  }
  if (!scoped) addContributions();

  function addContributions(trigger?: string) {
    for (const field of contributionFieldsForTrigger(trigger)) {
      if (inScope(field.path, options.scope)) push({ value: field.path, label: label(field), detail: field.path, type: field.kind });
    }
  }
  for (const key of Object.keys(options.globals ?? {}).sort((left, right) => left.localeCompare(right))) {
    const type = options.globalTypes && Object.hasOwn(options.globalTypes, key) ? options.globalTypes[key] : undefined;
    const variable = { value: `globals.${key}`, label: key, detail: `globals.${key}` };
    push(type ? { ...variable, type, sensitive: type === 'secret' } : variable);
  }
  for (const path of options.captures ?? []) {
    // Captures are host-injected, so they bypass the registry leaf-name scope.
    push({
      value: path,
      label: i18n.global.t('schemaForm.captureVariable', {}, { locale }),
      detail: i18n.global.t('schemaForm.captureVariableHint', {}, { locale }),
    });
  }
  return variables;
}
