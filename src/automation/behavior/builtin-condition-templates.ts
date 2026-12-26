import type { ConditionTemplate, ConditionTemplateParam, ConditionTemplateRow } from './condition-templates.ts';
import type { Localized } from './types.ts';
import { liveGoalTemplates } from './live-goal-templates.ts';
import { EVENT_CATALOG } from '../contracts/generated/event-catalog.generated.ts';
import { fieldsForTrigger } from './fields.ts';

const copy = (key: string, fallback: string): Localized => ({ default: fallback, i18key: `automations.conditionPresets.${key}` });
const param = (key: string, label: string, kind: ConditionTemplateParam['kind'], value: string): ConditionTemplateParam => ({
  key, label: copy(key, label), kind, default: value, ...(kind === 'number' ? { min: 1, step: 1 } : {}),
});
const reference = (path: string, operator: ConditionTemplateRow['operator'], key: string): ConditionTemplateRow => ({
  path, operator, value: { param: key },
});
function preset(id: string, title: string, description: string, triggers: string[], rows: ConditionTemplateRow[], params?: ConditionTemplateParam[]): ConditionTemplate {
  return { id, title: copy(id, title), description: copy(`${id}Description`, description), triggers: [...triggers], rows, params };
}

const chat = ['live.chat'];
const gift = ['live.gift'];
const like = ['live.like'];
const viewerEvents = [...chat, ...gift, ...like, 'live.follow', 'live.share', 'live.join', 'live.subscription'];

/** Only real event fields and literal matcher operators. No processor dependency. */
export function builtinConditionTemplates(): ConditionTemplate[] {
  return [
    preset('chatKeyword', 'Message contains text', 'Match a word or phrase in the chat message.', chat,
      [reference('event.data.comment', 'contains', 'keyword')], [param('keyword', 'Text', 'text', 'hello')]),
    preset('chatCommand', 'Chat command', 'Match the beginning of a chat message.', chat,
      [reference('event.data.comment', 'starts-with', 'command')], [param('command', 'Command', 'text', '!help')]),
    preset('specificGift', 'Specific gift', 'Match a gift by its name.', gift,
      [reference('event.data.giftName', 'eq', 'gift')], [param('gift', 'Gift', 'gift', 'Rose')]),
    preset('minimumGift', 'Minimum TikTok diamond value', 'Match gifts with the specified per-gift diamond value or higher. Other currencies do not match.', gift,
      [reference('event.data.diamondCount', 'gte', 'diamonds')], [param('diamonds', 'Diamonds', 'number', '100')]),
    preset('minimumGiftCount', 'Minimum gift count', 'Match a gift event with at least this many gifts.', gift,
      [reference('event.data.repeatCount', 'gte', 'giftCount')], [param('giftCount', 'Gifts', 'number', '5')]),
    preset('subscriptionDuration', 'Minimum subscription duration', 'Match subscription events reporting at least this many months.', ['live.subscription'],
      [reference('event.data.months', 'gte', 'months')], [param('months', 'Months', 'number', '3')]),
    preset('likePacket', 'Minimum likes in a packet', 'Match an individual like event, not the room total.', like,
      [reference('event.data.count', 'gte', 'likes')], [param('likes', 'Likes', 'number', '15')]),
    ...liveGoalTemplates(),
    preset('specificViewer', 'Specific viewer', 'Match events from one viewer by their stored identity. Select a known viewer or enter the exact identity.', viewerEvents,
      [reference('event.user.uniqueId', 'eq-text', 'viewer')], [param('viewer', 'Viewer', 'user', '')]),
    preset('subscribers', 'Subscribers only', 'Match events explicitly marked as coming from a subscriber.', viewerEvents,
      [{ path: 'event.user.isSubscriber', operator: 'is-true', value: '' }]),
    preset('moderators', 'Channel moderators only', 'Match events explicitly marked as coming from a moderator.', viewerEvents,
      [{ path: 'event.user.isModerator', operator: 'is-true', value: '' }]),
    preset('viewerCount', 'Minimum audience', 'Match room statistics at or above this viewer count.', ['live.room_stats'],
      [reference('event.data.viewers', 'gte', 'viewers')], [param('viewers', 'Viewers', 'number', '100')]),
    preset('pointsBalance', 'Minimum points balance', 'Match awarded points events with at least this resulting balance.', ['points.awarded'],
      [reference('event.data.totalPoints', 'gte', 'points')], [param('points', 'Points', 'number', '100')]),
  ];
}

export function builtinConditionTemplatesFor(trigger: string): ConditionTemplate[] {
  const replacement = EVENT_CATALOG.find(entry => entry.v1 && entry.legacyId === trigger);
  const templates = builtinConditionTemplates().filter(template => template.triggers.includes(replacement?.id ?? trigger));
  if (!replacement) return templates;

  // An existing rule may still use an older payload shape. Offer only presets
  // whose fields exist in that rule's trigger contract.
  const paths = new Set(fieldsForTrigger(trigger).map(field => field.path));
  return templates.filter(template => template.rows.every(row => paths.has(row.path)));
}
