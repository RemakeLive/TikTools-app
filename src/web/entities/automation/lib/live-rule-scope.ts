import { MAX_EVENT_FILTERS } from '@automation/behavior/schema.ts';
import type { EventFilter, LiveEvent } from '@automation/behavior/types.ts';
import { liveTopic, TIKTOK_PROVIDER_ID } from '@automation/live-topics.ts';

export type RuleConditions = Pick<LiveEvent, 'filters' | 'anyOf' | 'matchMode'>;

function isGuard(filter: EventFilter | undefined): boolean {
  return filter?.path === 'event.platform' && filter.operator === 'eq'
    && filter.value === TIKTOK_PROVIDER_ID && filter.as === undefined && filter.values === undefined && filter.quantifier === undefined;
}

function guardIndex(rows: EventFilter[]): number {
  if (rows.length > MAX_EVENT_FILTERS) return -1;
  const index = rows.findIndex(isGuard);
  return index >= 0 && !rows.slice(index + 1).some(isGuard) ? index : -1;
}

/** A provider check must be mandatory, either at the root or in every
 * alternative. A check in an OR row never establishes a restriction. */
export function liveRuleScope(event: LiveEvent) {
  const topic = liveTopic(event.trigger);
  if (!topic) return;
  if (topic.legacyId === event.trigger) return 'legacy';
  const groups = event.anyOf;
  if ((event.matchMode === undefined || event.matchMode === 'and') && guardIndex(event.filters) >= 0) return 'main';
  if (groups?.length && groups.every(group => guardIndex(group) >= 0)) return 'group';
}

function withoutGuard(rows: EventFilter[]) {
  const slot = guardIndex(rows);
  return rows.filter((_, index) => index !== slot);
}

export function editableConditions(event: LiveEvent): RuleConditions {
  const scope = liveRuleScope(event);
  let { filters, anyOf } = event;
  if (scope === 'main') filters = withoutGuard(filters);
  if (scope === 'group') {
    anyOf = anyOf?.map(withoutGuard);
    if (anyOf?.length === 1 && !anyOf[0]?.length) anyOf = undefined;
  }
  return { filters, anyOf, matchMode: event.matchMode };
}

// Preserve positional captures for unchanged rows. Newly scoped groups and
// previously trailing guards keep the provider after the payload.
function restoreGuard(rows: EventFilter[], before: EventFilter[] = []) {
  const slot = guardIndex(before);
  const index = slot >= 0 && slot < before.length - 1 ? Math.min(slot, rows.length) : rows.length;
  const guard: EventFilter = { path: 'event.platform', operator: 'eq', value: TIKTOK_PROVIDER_ID };
  return [...rows.slice(0, index), guard, ...rows.slice(index)];
}

export function keepLiveScope(event: LiveEvent, next: RuleConditions): RuleConditions {
  const scope = liveRuleScope(event);
  if (scope !== 'group' && scope !== 'main') return next;
  if (scope === 'main' && next.matchMode !== 'or' && next.filters.length < MAX_EVENT_FILTERS) {
    return { ...next, filters: restoreGuard(next.filters, event.filters) };
  }
  const groups = next.anyOf?.length ? next.anyOf : [[]];
  // Never let normalization discard a thirteenth row containing the guard.
  if (groups.some(group => group.length >= MAX_EVENT_FILTERS)) {
    return { filters: event.filters, matchMode: event.matchMode, anyOf: event.anyOf };
  }
  return { ...next, anyOf: groups.map((group, index) => restoreGuard(group, event.anyOf?.[index])) };
}
