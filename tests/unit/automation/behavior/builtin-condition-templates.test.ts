import { describe, expect, test } from 'vitest';
import { builtinConditionTemplates, builtinConditionTemplatesFor, hostedConditionTemplatesFor } from '@automation/behavior/builtin-condition-templates.ts';
import { applyConditionTemplate, validConditionTemplateAnswers } from '@automation/behavior/condition-templates.ts';
import { parseChatCommand } from '@automation/behavior/chat-command.ts';
import { fieldsForTrigger, operatorsFor } from '@automation/behavior/fields.ts';
import { matchesAllFilters } from '@automation/behavior/testing/filter-matcher.ts';
import { EVENT_KIND, defined } from '@tests/shared/index.ts';

const templates = builtinConditionTemplates();
const get = (id: string) => defined(templates.find(template => template.id === id));

describe('built-in condition templates', () => {
  test('uses trigger-specific fields and never advertises nonexistent processor paths', () => {
    expect(new Set(templates.map(template => template.id)).size).toBe(templates.length);
    expect(templates.length).toBeGreaterThanOrEqual(10);
    for (const template of templates) {
      for (const trigger of template.triggers) {
        const fields = fieldsForTrigger(trigger);
        for (const row of template.rows) {
          expect(row.path).not.toContain('event.intel');
          const field = defined(fields.find(field => field.path === row.path));
          expect(operatorsFor(field.kind)).toContain(row.operator);
        }
      }
    }
    const legacyGiftPresets = builtinConditionTemplatesFor(EVENT_KIND.tiktokGift).map(template => template.id);
    expect(legacyGiftPresets).toContain('minimumGift');
    expect(legacyGiftPresets).not.toContain('chatCommand');
    expect(templates.flatMap(template => template.triggers)).not.toContain(EVENT_KIND.tiktokGift);
    expect(builtinConditionTemplatesFor(EVENT_KIND.liveChat).map(template => template.id)).toContain('chatCommand');
    expect(builtinConditionTemplatesFor('unsupported')).toEqual([]);
  });

  test('catalog entries are complete and freshly materialized', () => {
    for (const template of templates) {
      expect(template.triggers.length).toBeGreaterThan(0);
      expect(template.rows.length).toBeGreaterThan(0);
      const parameters = (template.params ?? []).map(param => param.key);
      const references = template.rows.flatMap(row => typeof row.value === 'string' ? [] : [row.value.param]);
      expect(new Set(parameters).size).toBe(parameters.length);
      expect(new Set(references)).toEqual(new Set(parameters));
      expect(template.triggers).toEqual([...new Set(template.triggers)]);
    }
    const first = defined(builtinConditionTemplatesFor(EVENT_KIND.liveChat)[0]);
    first.rows.length = 0;
    first.triggers.length = 0;
    expect(defined(builtinConditionTemplatesFor(EVENT_KIND.liveChat)[0]).rows).not.toHaveLength(0);
  });

  test('canonical and legacy like triggers offer both goals, but absent counters do not match', () => {
    for (const trigger of [EVENT_KIND.tiktokLike, EVENT_KIND.liveLike]) {
      const goals = builtinConditionTemplatesFor(trigger).filter(template => template.id.startsWith('likes-goal-'));
      expect(goals).toHaveLength(2);
      for (const goal of goals) {
        const filters = applyConditionTemplate(goal, { goal: '150' });
        expect(matchesAllFilters(filters, { type: trigger, data: { count: 45, total: 150 } })).toBe(false);
        const observed = { previous: 105, total: 150 };
        expect(matchesAllFilters(filters, { type: trigger, data: { aggregation: { global: observed, user: observed } } })).toBe(true);
      }
    }
  });

  test('filters actual chat and gift events, without requiring enrichment', () => {
    const starts = applyConditionTemplate(get('chatStartsWith'), { keyword: '!help' });
    expect(matchesAllFilters(starts, { data: { comment: '!helper' } })).toBe(true);
    expect(matchesAllFilters(starts, { data: { comment: 'say !help' } })).toBe(false);
    expect(matchesAllFilters(applyConditionTemplate(get('specificGift'), { gift: 'Rose' }), { data: { giftName: 'Rose' } })).toBe(true);
    expect(matchesAllFilters(applyConditionTemplate(get('specificGift'), { gift: 'Rose' }), { data: { giftName: 'Other' } })).toBe(false);
    expect(matchesAllFilters(applyConditionTemplate(get('subscribers'), {}), { user: { isSubscriber: true } })).toBe(true);
    expect(matchesAllFilters(applyConditionTemplate(get('subscribers'), {}), { user: {} })).toBe(false);
  });

  test('a specific command compares the entire lowercased token, prefix and literal digits', () => {
    const preset = get('chatCommand');
    const filters = applyConditionTemplate(preset, { command: '!Hello' });
    for (const command of ['hello', '!', '! hello', '!!hello', '!hello Ana', '¡hello']) {
      expect(validConditionTemplateAnswers(preset, { command })).toBe(false);
    }
    for (const comment of ['!hello', '!HELLO Ana', '!hello\tAna']) {
      expect(matchesAllFilters(filters, { data: parseChatCommand(comment) })).toBe(true);
    }
    for (const comment of ['!helloworld', '!hello!', '/hello', ' !hello', 'say !hello']) {
      expect(matchesAllFilters(filters, { data: parseChatCommand(comment) })).toBe(false);
    }
    const digits = applyConditionTemplate(preset, { command: '/01' });
    expect(matchesAllFilters(digits, { data: parseChatCommand('/1') })).toBe(false);
    expect(matchesAllFilters(digits, { data: parseChatCommand('/01') })).toBe(true);
  });

  test('command presets accept the seven host prefixes and preserve Unicode arguments', () => {
    expect(fieldsForTrigger(EVENT_KIND.liveChat)[0]?.path).toBe('event.data.comment');
    const any = applyConditionTemplate(get('anyChatCommand'), {});
    const args = applyConditionTemplate(get('chatCommandArgs'), { keyword: 'Luna' });
    const slash = applyConditionTemplate(get('chatCommandPrefix'), { prefix: '/' });
    expect(validConditionTemplateAnswers(get('chatCommandPrefix'), { prefix: '!!' })).toBe(false);
    for (const prefix of '!/-.$>?') {
      const data = parseChatCommand(prefix + 'CANCIÓN\u0085  Luna  Azul\u3000');
      expect(data).toEqual({ prefix, command: 'canción', args: 'Luna  Azul' });
      expect(matchesAllFilters(any, { data })).toBe(true);
      expect(matchesAllFilters(slash, { data })).toBe(prefix === '/');
      expect(matchesAllFilters(args, { data })).toBe(true);
    }
    expect(matchesAllFilters(args, { data: parseChatCommand('/luna') })).toBe(false);
    for (const comment of ['! play', '!!play', '-', '/🍎', 'Hola', 'x /play', '¡play', '', undefined]) {
      const data = parseChatCommand(comment);
      expect(data).toBeUndefined();
      expect(matchesAllFilters(any, { data })).toBe(false);
    }
  });

  test('Kick reward templates match title, channel points, message and sender on accepted notices', () => {
    const rewards = hostedConditionTemplatesFor(EVENT_KIND.liveRoomNotice);
    const reward = (id: string) => defined(rewards.find(template => template.id === id));
    const filters = [
      ...applyConditionTemplate(reward('specificReward'), { rewardTitle: 'Wave' }),
      ...applyConditionTemplate(reward('minimumRewardCost'), { channelPoints: '250' }),
      ...applyConditionTemplate(reward('rewardMessage'), { keyword: 'team' }),
      ...applyConditionTemplate(reward('specificViewer'), { viewer: 'Luna' }),
    ];
    const data = { content: 'Wave', cost: 250, comment: 'Go team!' };
    const user = { uniqueId: 'Luna' };
    expect(matchesAllFilters(filters, { data, user })).toBe(true);
    expect(matchesAllFilters(filters, { data: { ...data, content: 'Wave twice' }, user })).toBe(false);
    expect(matchesAllFilters(filters, { data: { ...data, cost: 249 }, user })).toBe(false);
    expect(matchesAllFilters(filters, { data: { ...data, comment: '' }, user })).toBe(false);
    expect(matchesAllFilters(filters, { data, user: {} })).toBe(false);
    expect(builtinConditionTemplatesFor(EVENT_KIND.liveRoomNotice)).toEqual([]);
  });

  test('Kick gift amounts preserve all relay digits and gift messages require actual text', () => {
    const gifts = hostedConditionTemplatesFor(EVENT_KIND.liveGift);
    const amount = defined(gifts.find(template => template.id === 'kickGiftAmount'));
    const message = defined(gifts.find(template => template.id === 'giftMessage'));
    const kicks = '12345678901234567890';
    expect(validConditionTemplateAnswers(amount, { kicks })).toBe(true);
    for (const invalid of ['0', '1e3', '01', '1.5', kicks + '0']) {
      expect(validConditionTemplateAnswers(amount, { kicks: invalid })).toBe(false);
    }
    const filters = [...applyConditionTemplate(amount, { kicks }), ...applyConditionTemplate(message, { keyword: 'team' })];
    const comment = 'Go team!';
    expect(matchesAllFilters(filters, { data: { giftAmount: kicks, comment } })).toBe(true);
    expect(matchesAllFilters(filters, { data: { giftAmount: '12345678901234567891', comment } })).toBe(false);
    expect(matchesAllFilters(filters, { data: { giftAmount: kicks } })).toBe(false);
    expect(hostedConditionTemplatesFor(EVENT_KIND.liveChat)).toEqual([]);
  });

  test('canonical gifts and subscriptions use compatible real fields', () => {
    const diamonds = applyConditionTemplate(get('minimumGift'), { diamonds: '100' });
    expect(builtinConditionTemplatesFor(EVENT_KIND.liveGift).map(template => template.id)).toContain('minimumGift');
    expect(matchesAllFilters(diamonds, { data: { diamondCount: 100, repeatCount: 1 } })).toBe(true);
    expect(matchesAllFilters(diamonds, { data: { diamondCount: 0, amount: '1000', unit: 'bits' } })).toBe(false);
    const count = applyConditionTemplate(get('minimumGiftCount'), { giftCount: '5' });
    expect(matchesAllFilters(count, { data: { repeatCount: 5, diamondCount: 0 } })).toBe(true);
    expect(matchesAllFilters(count, { data: { repeatCount: 4 } })).toBe(false);
    const months = applyConditionTemplate(get('subscriptionDuration'), { months: '3' });
    expect(matchesAllFilters(months, { data: { months: 3 } })).toBe(true);
    expect(matchesAllFilters(months, { data: { months: null } })).toBe(false);
    expect(matchesAllFilters(months, { data: {} })).toBe(false);
  });

  test('specific viewer matches literal identities without numeric or case coercion', () => {
    const numeric = applyConditionTemplate(get('specificViewer'), { viewer: '0123' });
    expect(matchesAllFilters(numeric, { user: { uniqueId: '0123' } })).toBe(true);
    expect(matchesAllFilters(numeric, { user: { uniqueId: '123' } })).toBe(false);
    const mixed = applyConditionTemplate(get('specificViewer'), { viewer: 'Provider:Alice' });
    expect(matchesAllFilters(mixed, { user: { uniqueId: 'provider:alice' } })).toBe(false);
    expect(matchesAllFilters(mixed, { user: { uniqueId: 'Provider:Alice' } })).toBe(true);
  });

  test('requires valid configurable values before applying', () => {
    expect(validConditionTemplateAnswers(get('specificViewer'), {})).toBe(false);
    expect(validConditionTemplateAnswers(get('specificViewer'), { viewer: 'Luna' })).toBe(true);
    for (const value of ['0', '-1', '0.5', 'Infinity', 'abc', '', '9007199254740993', '0x10', '0b10', '1e3', '20.0']) {
      expect(validConditionTemplateAnswers(get('likePacket'), { likes: value })).toBe(false);
    }
    expect(validConditionTemplateAnswers(get('likePacket'), { likes: '20' })).toBe(true);
    const boundary = '9007199254740991';
    expect(validConditionTemplateAnswers(get('likePacket'), { likes: boundary })).toBe(true);
    expect(applyConditionTemplate(get('likePacket'), { likes: boundary })[0]?.value).toBe(boundary);
  });
});
