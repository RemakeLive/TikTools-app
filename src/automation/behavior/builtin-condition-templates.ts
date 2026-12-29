import type { ConditionTemplate, ConditionTemplateParam, ConditionTemplateRow } from './condition-templates.ts';
import type { Localized } from './types.ts';
import { liveGoalTemplates } from './live-goal-templates.ts';
import { liveTopic } from '../live-topics.ts';
import { fieldsForTrigger } from './fields.ts';
import { CHAT_COMMAND_PREFIXES } from './chat-command.ts';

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

function specificViewer(triggers: string[]): ConditionTemplate {
  return preset('specificViewer', 'Specific viewer', 'Match events from one viewer by their stored identity. Select a known viewer or enter the exact identity.', triggers,
    [reference('event.user.uniqueId', 'eq-text', 'viewer')], [param('viewer', 'Viewer', 'user', '')]);
}

/** The public relay carries Kick redemptions as room notices and gift amounts as decimal strings. */
export function hostedConditionTemplatesFor(trigger: string): ConditionTemplate[] {
  if (trigger === 'live.gift') {
    return [
      preset('kickGiftAmount', 'Exact KICKs amount', 'Match a gift worth exactly this many KICKs.', gift,
        [reference('event.data.giftAmount', 'eq-text', 'kicks')], [param('kicks', 'KICKs', 'digits', '500')]),
      preset('giftMessage', 'Gift message contains text', 'Find a word or phrase in the message attached to a gift.', gift,
        [reference('event.data.comment', 'contains', 'keyword')], [param('keyword', 'Text', 'text', '')]),
    ];
  }
  if (trigger !== 'live.room_notice') return [];
  const reward = [trigger];
  return [
    preset('specificReward', 'Specific Kick reward', 'Enter the full title of the redeemed reward.', reward,
      [reference('event.data.content', 'eq-text', 'rewardTitle')], [param('rewardTitle', 'Reward title', 'text', '')]),
    preset('minimumRewardCost', 'Minimum reward cost', 'Match rewards that cost at least this many channel points.', reward,
      [reference('event.data.cost', 'gte', 'channelPoints')], [param('channelPoints', 'Channel points', 'number', '100')]),
    preset('rewardMessage', 'Reward message contains text', 'Find a word or phrase in the viewer’s redemption message.', reward,
      [reference('event.data.comment', 'contains', 'keyword')], [param('keyword', 'Text', 'text', '')]),
    specificViewer(reward),
  ];
}

/** Only real event fields and literal matcher operators. No processor dependency. */
export function builtinConditionTemplates(): ConditionTemplate[] {
  return [
    preset('chatKeyword', 'Message contains text', 'Match a word or phrase in the chat message.', chat,
      [reference('event.data.comment', 'contains', 'keyword')], [param('keyword', 'Text', 'text', 'hello')]),
    preset('chatCommand', 'Specific command', 'Enter !help or /play. Extra words after the command are allowed.', chat, [
      { path: 'event.data.prefix', operator: 'eq-text', value: { param: 'command', commandPart: 'prefix' } },
      { path: 'event.data.command', operator: 'eq-text', value: { param: 'command', commandPart: 'command' } },
    ], [param('command', 'Command', 'command', '!help')]),
    preset('anyChatCommand', 'Any command', 'Match a command starting with ! / - . $ > or ?', chat,
      [{ path: 'event.data.prefix', operator: 'in', value: '', values: [...CHAT_COMMAND_PREFIXES] }]),
    preset('chatCommandPrefix', 'Command prefix', 'Choose the symbol directly before the command name.', chat,
      [reference('event.data.prefix', 'eq-text', 'prefix')], [param('prefix', 'Prefix', 'prefix', '!')]),
    preset('chatCommandArgs', 'Command arguments', 'Find text after a command, like Blue in /play Blue Moon.', chat,
      [reference('event.data.args', 'contains', 'keyword')], [param('keyword', 'Text', 'text', 'Blue')]),
    preset('chatStartsWith', 'Message starts with', 'Match the first characters of a message, including partial words.', chat,
      [reference('event.data.comment', 'starts-with', 'keyword')], [param('keyword', 'Text', 'text', 'hello')]),
    preset('specificGift', 'Specific gift', 'Match a gift by its name.', gift,
      [reference('event.data.giftName', 'eq', 'gift')], [param('gift', 'Gift', 'gift', 'Rose')]),
    preset('minimumGift', 'Minimum TikTok diamond value', 'Match gifts with the specified per-gift diamond value or higher. Other currencies do not match.', gift,
      [reference('event.data.diamondCount', 'gte', 'diamonds')], [param('diamonds', 'Diamonds', 'number', '100')]),
    preset('minimumGiftCount', 'Minimum gift count', 'Match a gift event with at least this many gifts.', gift,
      [reference('event.data.repeatCount', 'gte', 'giftCount')], [param('giftCount', 'Gifts', 'number', '5')]),
    preset('giftedSubscriptions', 'Gifted subscriptions', 'Match subscriptions given to other viewers.', ['live.subscription'],
      [{ path: 'event.data.gifted', operator: 'is-true', value: '' }]),
    preset('subscriptionDuration', 'Minimum subscription duration', 'Match subscription events reporting at least this many months.', ['live.subscription'],
      [reference('event.data.months', 'gte', 'months')], [param('months', 'Months', 'number', '3')]),
    preset('likePacket', 'Minimum likes in a packet', 'Match an individual like event, not the room total.', like,
      [reference('event.data.count', 'gte', 'likes')], [param('likes', 'Likes', 'number', '15')]),
    ...liveGoalTemplates(),
    specificViewer(viewerEvents),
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
  const replacement = liveTopic(trigger);
  const templates = builtinConditionTemplates().filter(template => template.triggers.includes(replacement?.id ?? trigger));
  if (replacement?.legacyId !== trigger) return templates;

  // An existing rule may still use an older payload shape. Offer only presets
  // whose fields exist in that rule's trigger contract.
  const paths = new Set(fieldsForTrigger(trigger).map(field => field.path));
  return templates.filter(template => template.rows.every(row => paths.has(row.path)));
}
