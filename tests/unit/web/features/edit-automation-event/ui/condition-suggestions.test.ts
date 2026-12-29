import { EVENT_KIND } from '@tests/shared/index.ts';
import { newFilter } from '@/entities/automation/lib/conditions.ts';
import { expect, it } from 'vitest';
import { conditionSuggestions, rebaseHostedConditions } from '@/features/edit-automation-event/model/use-condition-rows.ts';

it('suggests unique action codes newest first without dropping zero or accepting objects', () => {
  const samples = [{ action: 2 }, { action: 0 }, { action: 2 }, { action: {} }, null];
  expect(conditionSuggestions('event.data.action', samples)).toEqual(['2', '0']);
});

it('excludes private and unregistered fields from completions', () => {
  const samples = [{ nickname: 'name', comment: 'private', other: 'value', action: 3 }];
  for (const path of ['event.user.nickname', 'event.data.comment', 'event.data.other', 'event.user.action']) {
    expect(conditionSuggestions(path, samples)).toEqual([]);
  }
});

it('defaults to the reward title and suggests only hosted redemption titles', () => {
  const trigger = EVENT_KIND.liveRoomNotice;
  const path = 'event.data.content';
  const samples = [{ content: 'Wave' }, { content: 'Dance' }, { content: 'Wave' }, { content: 2 }];
  expect(newFilter(trigger)).toMatchObject({ path, operator: 'eq' });
  expect(conditionSuggestions(path, samples, trigger)).toEqual(['Wave', 'Dance']);
  expect(conditionSuggestions(path, samples)).toEqual([]);
  expect(conditionSuggestions(path, samples, EVENT_KIND.liveChat)).toEqual([]);
});

it('keeps numeric reward costs and excludes viewer input', () => {
  const trigger = EVENT_KIND.liveRoomNotice;
  const samples = [{ cost: 100, comment: 'message' }, { cost: 'invalid' }, { cost: 0 }];
  expect(conditionSuggestions('event.data.cost', samples, trigger)).toEqual(['0', '100']);
  expect(conditionSuggestions('event.data.comment', samples, trigger)).toEqual([]);
});

it('preserves the full precision of hosted gift amounts', () => {
  const amount = '99999999999999999999';
  const samples = [{ giftAmount: amount }, { giftAmount: 5 }, { giftAmount: '01' }];
  expect(conditionSuggestions('event.data.giftAmount', samples, EVENT_KIND.liveGift)).toEqual([amount]);
});

it('moves only unsupported blank rows to the reward field when switching from gifts', () => {
  const blank = { ...newFilter(EVENT_KIND.liveGift), path: 'event.data.giftName', as: 'gift' };
  const configured = { ...blank, value: 'Rose' };
  const list = { ...blank, operator: 'in', values: ['Rose'] } as const;
  const unary = { path: 'event.data.repeatEnd', operator: 'is-true', value: '' } as const;
  const shared = { ...blank, path: 'event.data.comment' };
  const next = rebaseHostedConditions(EVENT_KIND.liveRoomNotice, {
    filters: [blank, configured, unary, shared],
    anyOf: [[blank], [{ ...list, values: [...list.values] }]],
  });
  const reward = { ...blank, path: 'event.data.content', operator: 'eq' };
  expect(next.filters).toEqual([reward, configured, unary, shared]);
  expect(next.anyOf).toEqual([[reward], [list]]);
});
