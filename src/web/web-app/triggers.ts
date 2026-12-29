import type { BuiltinEventType } from '@automation/contracts/events.ts';
import type { LiveEvent } from '@automation/behavior/types.ts';

/** Only topics emitted by the authenticated public feed can drive web rules. */
export const HOSTED_TRIGGERS = [
  'live.chat', 'live.gift', 'live.follow', 'live.like', 'live.share', 'live.join', 'live.subscription', 'live.room_notice',
] as const satisfies readonly BuiltinEventType[];

export type HostedTrigger = typeof HOSTED_TRIGGERS[number];

export function isHostedTrigger(value: string): value is HostedTrigger {
  return HOSTED_TRIGGERS.some(trigger => trigger === value);
}

// The public relay omits private identities, membership flags, processors and totals.
// Intersect these paths with the shared registry so presets and pickers stay in sync.
const relayFields: Record<HostedTrigger, readonly string[]> = {
  // Command parts are derived locally from the public comment before matching.
  'live.chat': ['event.data.comment', 'event.data.prefix', 'event.data.command', 'event.data.args'],
  'live.gift': ['event.data.giftName', 'event.data.repeatCount', 'event.data.streakable', 'event.data.repeatEnd', 'event.data.giftAmount', 'event.data.comment'],
  'live.like': ['event.data.count'],
  'live.follow': ['event.data.action'],
  'live.share': ['event.data.action'],
  'live.join': [],
  'live.subscription': ['event.data.months', 'event.data.memberCount', 'event.data.gifted'],
  'live.room_notice': ['event.data.content', 'event.data.cost', 'event.data.comment'],
};

export function isHostedEventField(trigger: string, path: string): boolean {
  return isHostedTrigger(trigger) && (
    path === 'event.user.uniqueId' || path === 'event.user.nickname' || relayFields[trigger].includes(path)
  );
}

export function unsupportedHostedFields(event: Pick<LiveEvent, 'trigger' | 'filters' | 'anyOf'>): string[] {
  const filters = [...event.filters, ...(event.anyOf ?? []).flat()];
  return [...new Set(filters.map(filter => filter.path).filter(path => !isHostedEventField(event.trigger, path)))];
}
