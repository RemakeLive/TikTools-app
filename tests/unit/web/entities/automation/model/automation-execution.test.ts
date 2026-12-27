import { expect, test } from 'vitest';
import { asEnvelope } from '@/entities/automation/model/automation-execution.ts';
import { EVENT_KIND } from '@tests/shared/index.ts';

test('wraps a bare custom data object in an event envelope', () => {
  expect(asEnvelope({ comment: '!play vaundy', isHistory: false }, EVENT_KIND.liveChat)).toEqual({
    type: EVENT_KIND.liveChat,
    data: { comment: '!play vaundy', isHistory: false },
  });
});

test('keeps a full custom envelope untouched', () => {
  const envelope = { type: EVENT_KIND.liveGift, data: { giftName: 'Rose' }, user: { uniqueId: 'a' } };
  expect(asEnvelope(envelope, EVENT_KIND.liveChat)).toBe(envelope);
});
