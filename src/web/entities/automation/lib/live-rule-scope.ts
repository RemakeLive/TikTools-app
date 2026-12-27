import { MAX_EVENT_FILTERS } from '@automation/behavior/schema.ts';
import type { EventFilter, LiveEvent } from '@automation/behavior/types.ts';
import { liveTopic, TIKTOK_PROVIDER_ID } from '@automation/live-topics.ts';

export type RuleConditions = Pick<LiveEvent, 'filters' | 'anyOf' | 'matchMode'>;

function isGuard(filter: EventFilter | undefined): boolean {
  return filter?.path === 'event.platform' && filter.operator === 'eq'
    && filter.value === TIKTOK_PROVIDER_ID && !filter.as && !filter.values;
}

/** Recognize only the mandatory trailing predicates written by the native LIVE
 * converter. An ordinary OR alternative must never be advertised as a scope. */
export function liveRuleScope(event: LiveEvent) {
  const topic = liveTopic(event.trigger);
  if (!topic) return;
  if (topic.legacyId === event.trigger) return 'legacy';
  const groups = event.anyOf;
  if (groups?.length) {
    if (groups.every(group => group.length <= MAX_EVENT_FILTERS && isGuard(group.at(-1)))) return 'group';
  } else if (event.matchMode !== 'or' && isGuard(event.filters.at(-1))) return 'main';
}

/** The provider is edited separately from the payload. Keep its original
 * position for captures, even when a single group is the entire restriction. */
export function editableConditions(event: LiveEvent): RuleConditions {
  const scope = liveRuleScope(event);
  let { filters, anyOf } = event;
  if (scope === 'main') filters = filters.slice(0, -1);
  if (scope === 'group') {
    anyOf = anyOf?.map(group => group.slice(0, -1));
    if (anyOf?.length === 1 && !anyOf[0]?.length) anyOf = undefined;
  }
  return { filters, anyOf, matchMode: event.matchMode };
}

export function keepLiveScope(event: LiveEvent, next: RuleConditions): RuleConditions {
  const scope = liveRuleScope(event);
  if (scope !== 'group' && scope !== 'main') return next;
  const guard = (): EventFilter => ({ path: 'event.platform', operator: 'eq', value: TIKTOK_PROVIDER_ID });
  if (scope === 'main' && next.matchMode !== 'or' && next.filters.length < MAX_EVENT_FILTERS) {
    return { ...next, filters: [...next.filters, guard()] };
  }
  // OR rows are independent of the provider. Keep the guard in every AND
  // branch, or in a single mandatory group if there are no alternatives.
  const groups = next.anyOf?.length ? next.anyOf : [[]];
  return { ...next, anyOf: groups.map(group => [...group, guard()]) };
}
