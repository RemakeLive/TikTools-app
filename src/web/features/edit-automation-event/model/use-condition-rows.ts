import { computed, type Ref } from 'vue';
import type { ConditionField, ConditionOperator, ConditionRule } from '@remakelive/ui/advanced';
import { fieldsForTrigger, operatorsFor, operatorsForPath } from '@automation/behavior/fields.ts';
import type { LiveEvent, EventFilter, FilterOperator } from '@automation/behavior/types.ts';
import {
  captureAlias,
  conditionFields,
  filterValues,
  needsValue,
  newFilter,
  OPERATOR_CODE,
  withField,
  withOperator,
} from '@/entities/automation/lib/conditions.ts';
import { useAutomationText } from '@/entities/automation/model/use-automation-text.ts';
import { useHostedWorkspace } from '@/shared/model/hosted-workspace.ts';
import { isHostedEventField } from '@/web-app/triggers.ts';

const CUSTOM = '__custom__';

/** Only one value per condition; "in" keeps its list because that is its meaning. */
export function toSimple(filter: EventFilter): EventFilter {
  const values = filterValues(filter);
  return {
    path: filter.path,
    operator: filter.operator,
    value: values[0] ?? '',
    ...(filter.operator === 'in' ? { values } : {}),
    ...(needsValue(filter.operator) ? { as: captureAlias(filter.as) } : {}),
  };
}

function isOperator(value: string): value is FilterOperator {
  return Object.hasOwn(OPERATOR_CODE, value);
}

/** Translate edits without replacing Studio capture aliases or a custom path with the picker sentinel. */
export function editedFilter(trigger: string, filter: EventFilter, rule: ConditionRule, previous: ConditionRule): EventFilter {
  if (rule.field !== previous.field) return withField(trigger, filter, rule.field === CUSTOM ? null : rule.field);
  if (!isOperator(rule.operator)) return filter;
  if (rule.operator !== previous.operator) return withOperator(filter, rule.operator);
  if (rule.operator === 'in' && Array.isArray(rule.value)) return { ...filter, values: rule.value, value: '' };
  return typeof rule.value === 'string' ? { ...filter, value: rule.value, values: undefined } : filter;
}

// Only suggest short, non-personal values from tests of this event. Never copy
// chat messages, identity fields or arbitrary plugin payloads into the picker.
const suggestedFields = new Set([
  'action', 'method', 'unit', 'command', 'count', 'amount', 'followCount', 'shareCount',
  'diamondCount', 'repeatCount', 'comboCount', 'likeCount', 'memberCount', 'viewers',
]);

export function conditionSuggestions(path: string, samples: readonly unknown[], hostedTrigger?: string): string[] {
  const key = path.slice('event.data.'.length);
  const reward = hostedTrigger === 'live.room_notice' && key === 'content';
  const giftAmount = hostedTrigger === 'live.gift' && key === 'giftAmount';
  const hostedNumber = (hostedTrigger === 'live.room_notice' && key === 'cost')
    || (hostedTrigger === 'live.subscription' && key === 'months');
  if (!path.startsWith('event.data.') || !(suggestedFields.has(key) || reward || hostedNumber || giftAmount)) return [];
  const result = new Set<string>();
  for (let i = samples.length - 1; i >= 0 && result.size < 8; i--) {
    const sample = samples[i];
    if (!sample || typeof sample !== 'object' || !Object.hasOwn(sample, key)) continue;
    const value: unknown = Reflect.get(sample, key);
    if (giftAmount) {
      if (typeof value === 'string' && /^[1-9]\d{0,19}$/.test(value)) result.add(value);
      continue;
    }
    if (!reward && typeof value === 'number' && Number.isFinite(value)) result.add(String(value));
    if (!hostedNumber && typeof value === 'string' && value.trim() && value.length <= (reward ? 256 : 64)) result.add(value);
  }
  return [...result];
}

function firstHostedFilter(trigger: string): EventFilter {
  const fields = fieldsForTrigger(trigger).filter(field => isHostedEventField(trigger, field.path));
  const first = fields.find(field => field.path.startsWith('event.data.')) ?? fields[0];
  const filter = newFilter(trigger);
  return first ? withField(trigger, filter, first.path) : filter;
}

export function rebaseHostedConditions(trigger: string, conditions: Pick<LiveEvent, 'filters' | 'anyOf'>) {
  const first = firstHostedFilter(trigger);
  function rebase(filter: EventFilter): EventFilter {
    if (isHostedEventField(trigger, filter.path) || !needsValue(filter.operator)
      || filter.value || filter.values?.length || !isHostedEventField(trigger, first.path)) return filter;
    return { ...filter, path: first.path, operator: first.operator };
  }
  return { filters: conditions.filters.map(rebase), anyOf: conditions.anyOf?.map(group => group.map(rebase)) };
}

/** Project trigger-specific fields and persisted filters onto the shared condition builder. */
export function useConditionRows(
  trigger: () => string,
  samples: () => readonly unknown[],
  conditions: Readonly<Ref<EventFilter[]>>,
) {
  const { locale, operatorName, t } = useAutomationText();
  const hosted = useHostedWorkspace();
  const fields = computed(() => conditionFields(trigger(), locale.value)
    .filter(field => !hosted || isHostedEventField(trigger(), field.path)));
  const byPath = computed(() => new Map(fields.value.map(field => [field.path, field])));

  function initialFilter(): EventFilter {
    return hosted ? firstHostedFilter(trigger()) : newFilter(trigger());
  }

  function operator(value: FilterOperator): ConditionOperator {
    return {
      value,
      label: `${operatorName(value)}  ${OPERATOR_CODE[value]}`,
      input: value === 'in' ? 'list' : needsValue(value) ? 'single' : 'none',
    };
  }

  const choices = computed<ConditionField[]>(() => {
    const result = fields.value.map((field): ConditionField => ({
      value: field.path,
      label: field.label,
      description: field.path,
      suggestions: field.options.length ? undefined : conditionSuggestions(field.path, samples(), hosted ? trigger() : undefined),
      kind: field.kind === 'number' || field.kind === 'boolean' ? field.kind : 'text',
      options: field.options.length ? field.options : undefined,
      customValue: field.kind === 'gift' || field.kind === 'user' || Boolean(field.options.length),
      operators: operatorsFor(field.kind).map(operator),
    }));
    if (hosted && conditions.value.every(filter => byPath.value.has(filter.path))) return result;
    // A provider template can compare an unregistered numeric path, e.g. an observed aggregation total.
    const customOperators = new Set(operatorsForPath(trigger(), ''));
    for (const filter of conditions.value) {
      if (!byPath.value.has(filter.path) && isOperator(filter.operator)) customOperators.add(filter.operator);
    }
    result.push({
      value: CUSTOM, label: t('automations.conditions.custom'), operators: Array.from(customOperators, operator),
    });
    return result;
  });

  const rows = computed(() => conditions.value.map((filter, index) => {
    const field = byPath.value.get(filter.path);
    return { index, filter, kind: field?.kind, options: field?.options ?? [], known: Boolean(field), unavailable: !!hosted && !field };
  }));

  const rules = computed<ConditionRule[]>(() => rows.value.map(({ filter, known }) => ({
    field: known ? filter.path : CUSTOM,
    operator: filter.operator,
    value: filter.operator === 'in' ? filterValues(filter) : needsValue(filter.operator) ? filter.value : undefined,
  })));

  function captureToken(index: number): string {
    const alias = captureAlias(conditions.value[index]?.as) ?? String(index);
    return `{{ match.${alias} }}`;
  }

  function conditionLabel(index: number): string {
    const filter = conditions.value[index];
    if (filter === undefined) return '';
    return `${index + 1}. ${filter.path} ${OPERATOR_CODE[filter.operator]} ${filterValues(filter).join(', ')}`;
  }

  return { choices, conditions, rows, rules, captureToken, conditionLabel, initialFilter };
}
