import { registerEventVariant, fieldsForEventType, sampleEventForType, type RegistryField } from '@automation/event-registry.ts';
import type { LiveEvent } from '@automation/behavior/types.ts';
import { KICK_PROVIDER_ID } from './api/discovery.ts';
import { isHostedEventField } from './triggers.ts';

function field(key: string, label: string, name: string, kind: 'string' | 'number' = 'string'): RegistryField {
  return {
    path: 'event.data.' + key, kind, tsType: kind, optional: true,
    label: { default: label, i18key: 'automations.conditionPresets.' + name },
  };
}

// The relay maps accepted redemptions to room notices. Unlike ordinary
// desktop notices they include a viewer, a reward title and its cost.
export function registerRelayFields() {
  const chat = fieldsForEventType('live.chat').filter(item =>
    item.path === 'event.data.comment' || item.path.startsWith('event.user.'));
  const viewer = sampleEventForType('live.chat').user;
  const reward = 'live.room_notice';
  const gift = 'live.gift';
  const restoreReward = registerEventVariant(reward, [
    field('content', 'Reward title', 'rewardTitle'),
    field('cost', 'Channel points', 'channelPoints', 'number'),
    ...chat.filter(item => isHostedEventField(reward, item.path)),
  ], {
    ...sampleEventForType(reward), platform: KICK_PROVIDER_ID, user: viewer,
    data: { content: 'Wave', cost: 100, comment: 'Hello!', status: 'accepted' },
  });
  const restoreGift = registerEventVariant(gift, [
    ...fieldsForEventType(gift).filter(item => isHostedEventField(gift, item.path)),
    field('giftAmount', 'KICKs', 'kicks'),
    ...chat.filter(item => item.path === 'event.data.comment'),
  ], sampleEventForType(gift));
  return () => { restoreGift(); restoreReward(); };
}

// Keep ordinary gift tests on their original payload. A KICKs-specific
// condition needs its own example, without TikTok diamonds or streaks.
export function relaySample(trigger: string, rule?: LiveEvent) {
  const sample = sampleEventForType(trigger);
  if (trigger !== 'live.gift' || !rule) return sample;
  const filters = [...rule.filters, ...(rule.anyOf ?? []).flat()];
  if (!filters.some(({ path }) => path === 'event.data.giftAmount' || path === 'event.data.comment')) return sample;
  sample.platform = KICK_PROVIDER_ID;
  sample.data = { giftName: 'Star', giftAmount: '500', comment: 'Hello!', repeatCount: 1, repeatEnd: true, streakable: false };
  return sample;
}
