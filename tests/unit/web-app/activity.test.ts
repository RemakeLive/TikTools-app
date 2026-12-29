import { afterEach, expect, test, vi } from 'vitest';
import { createFakeControlClient, createStoreHarness } from '@/shared/lib/testing/fake-control-client.ts';
import { useWebActivity } from '@/web-app/activity.ts';

afterEach(() => {
  vi.useRealTimers();
});

function session() {
  vi.useFakeTimers();
  const host = createFakeControlClient(() => undefined);
  const activity = createStoreHarness(host.client).use(useWebActivity);
  activity.start('host', '42');
  return { activity, calls: host.calls };
}

test('only the final gift in a streak consumes the ID and awards points once', () => {
  const { activity } = session();
  const packet = {
    type: 'gift', msgId: '1000', isHistory: false,
    user: { nickname: 'Ana', uniqueId: 'ana' }, giftName: 'Rose', streakable: true,
  } as const;
  const final = { ...packet, repeatCount: 3, repeatEnd: true };
  expect(activity.push('42', { ...packet, repeatCount: 1, repeatEnd: false })).toBe(false);
  expect(activity.push('42', final)).toBe(true);
  expect(activity.push('42', final)).toBe(false);
  vi.runOnlyPendingTimers();
  expect(activity.analytics.summary?.totals).toMatchObject({ gifts: 3, giftEvents: 1 });
  expect(activity.analytics.summary?.topViewers[0]).toMatchObject({ gifts: 3, interactions: 3 });
  expect(activity.feed.events).toHaveLength(1);
  expect(activity.feed.events[0]?.points).toBe(3 * activity.rates.gift);
  activity.reset(true);
  expect(activity.feed.events).toHaveLength(0);
  expect(activity.analytics.summary).toBeNull();
});

test('a zero-count packet cannot earn a bonus or consume the real event', () => {
  const { activity } = session();
  const user = { nickname: 'Ana', uniqueId: 'ana' };
  const packet = { type: 'like', user, msgId: '1', isHistory: false } as const;
  expect(activity.push('42', { ...packet, likeCount: 0 }, 25)).toBe(false);
  expect(activity.feed.events).toHaveLength(0);
  expect(activity.push('42', { ...packet, likeCount: 3 }, 25)).toBe(true);
  vi.runOnlyPendingTimers();
  expect(activity.points.leaderboard[0]?.points).toBe(25);
  expect(activity.feed.events[0]?.pointsDelta).toBe(25);
  expect(activity.analytics.summary?.totals).toMatchObject({ likes: 3, likeEvents: 1 });
});

test('ranks gift and like quantities alongside chats and shares, excluding joins and follows', () => {
  const { activity } = session();
  const first = { isHistory: false, user: { nickname: 'Ana', uniqueId: 'ana' } } as const;
  const second = { isHistory: false, user: { nickname: 'Bob', uniqueId: 'bob' } } as const;
  activity.push('42', { ...first, type: 'member', msgId: '1' });
  activity.push('42', { ...first, type: 'social', action: 1, msgId: '2' });
  activity.push('42', { ...first, type: 'social', action: 3, msgId: '3' });
  activity.push('42', { ...first, type: 'chat', comment: 'hello', msgId: '4' });
  activity.push('42', { ...second, type: 'like', likeCount: 5, msgId: '5' });
  vi.runOnlyPendingTimers();

  expect(activity.analytics.summary?.topViewers).toMatchObject([
    { uniqueId: 'bob', interactions: 5 },
    { uniqueId: 'ana', interactions: 2 },
  ]);
  expect(activity.analytics.summary?.totals).toMatchObject({ follows: 1, joins: 1 });
});

test('the public session fills the shared tables and clears pending events on disconnect', () => {
  const { activity, calls } = session();
  const user = { nickname: 'Ana', uniqueId: 'ana' };
  activity.rates.like = 2;
  activity.push('42', { type: 'like', user, msgId: '1', isHistory: false, likeCount: 5 });
  activity.push('42', { type: 'roomUser', msgId: '2', isHistory: false, viewerCount: 12 });
  activity.push('42', { type: 'roomUser', msgId: '3', isHistory: false, viewerCount: 9 });
  vi.runOnlyPendingTimers();
  const snapshot = activity.analytics.summary;
  expect(snapshot?.days[0]).toMatchObject({ likes: 5, likeEvents: 1 });
  expect(snapshot?.hours[0]).toMatchObject({ peakViewers: 12 });
  expect(snapshot?.sessionList[0]).toMatchObject({ peakViewers: 12, endedAt: null });
  expect(activity.points.leaderboard[0]?.points).toBe(10);

  activity.push('42', { type: 'like', user, msgId: '4', isHistory: false, likeCount: 1 });
  activity.reset();
  vi.runOnlyPendingTimers();
  expect(snapshot?.totals.likes).toBe(5);
  expect(activity.analytics.summary).toBeNull();
  expect(activity.points.leaderboard).toHaveLength(0);
  expect(activity.rates.like).toBe(2);
  expect(calls).toEqual([]);
});

test('Kick gifts retain their exact currency and note while channel points never change loyalty totals', () => {
  const { activity } = session();
  const room = 'kick:33';
  const actor = { user: { uniqueId: 'kick:2', nickname: 'Joe' }, isHistory: false } as const;
  activity.reset();
  activity.start('host', room);
  activity.push(room, {
    ...actor, type: 'gift', msgId: 'gift01', giftName: 'Star', giftAmount: '500', comment: 'Nice!',
    repeatCount: 1, streakable: false, repeatEnd: true,
  });
  activity.push(room, {
    ...actor, type: 'redemption', msgId: 'reward1', rewardTitle: 'Wave', cost: 750, status: 'accepted', comment: '',
  });
  vi.runOnlyPendingTimers();
  expect(activity.analytics.summary?.totals).toMatchObject({ gifts: 1, giftEvents: 1, chats: 0, diamonds: 0 });
  expect(activity.points.leaderboard[0]?.points).toBe(activity.rates.gift);
  expect(activity.feed.events).toHaveLength(2);
  expect(activity.feed.events.find(event => event.kind === 'gift')?.i18nParams).toMatchObject({
    amount: '500', unit: 'KICKs', comment: 'Nice!',
  });
  activity.reset(true);
});

test('approval of a pending reward with the same identity appears exactly once', () => {
  const { activity } = session();
  const reward = {
    type: 'redemption', msgId: 'same', isHistory: false, user: { uniqueId: 'kick:27', nickname: 'Ana' },
    rewardTitle: 'Wave', cost: 20, comment: '',
  } as const;
  const accepted = { ...reward, status: 'accepted' } as const;
  expect(activity.push('42', { ...reward, status: 'pending' })).toBe(true);
  expect(activity.push('42', accepted)).toBe(true);
  expect(activity.push('42', accepted)).toBe(false);
  activity.reset(true);
});
