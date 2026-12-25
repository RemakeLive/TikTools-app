import { expect, it } from 'vitest';
import { conditionSuggestions } from '@/features/edit-automation-event/model/use-condition-rows.ts';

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
