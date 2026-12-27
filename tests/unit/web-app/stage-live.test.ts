import { expect, test, vi } from 'vitest';
import { effectScope, ref, type Ref } from 'vue';
import { useStageAlerts } from '@/web-app/useStageAlerts.ts';
import { defaults } from '@tiktools/stage-alerts';
import type { OverlaySignal } from '@tiktools/overlay-sdk';
import { createStageFeed, stageSignal } from '@/web-app/stage-live.ts';

const user = { uniqueId: 'ana', nickname: 'Ana', userId: '42', secUid: 'private' };
const chat = { method: 'WebcastChatMessage', type: 'chat', msgId: '22', user, comment: 'hello' } as const;

test('only new observations in each room can publish selected display data', () => {
  const send = vi.fn<(signal: OverlaySignal) => void>();
  const feed = createStageFeed(send);
  feed.push('1', { ...chat, isHistory: true });
  feed.push('1', { ...chat, msgId: '0' });
  expect(send).not.toHaveBeenCalled();
  feed.push('1', chat);
  feed.push('1', chat);
  feed.push('1', { ...chat, msgId: '23' });
  feed.push('2', chat);
  feed.close();
  feed.push('3', chat);
  expect(send).toHaveBeenCalledTimes(3);
  const first = send.mock.calls[0]?.[0];
  expect(first).toBeDefined();
  expect(stageSignal(defaults(), 'chat', first)).toEqual({
    kind: 'alert', signal: 'chat', text: 'Ana: hello',
  });
  expect(stageSignal(defaults(), 'gift', first)).toBeUndefined();
});

test('shares and unfinished streaks cannot trigger follow or gift alerts', () => {
  const sent: string[] = [];
  const feed = createStageFeed(signal => sent.push(signal.name));
  const social = {
    type: 'social', msgId: '1', method: 'WebcastSocialMessage', user, action: 3, followCount: 0, shareCount: 1,
  } as const;
  const gift = {
    type: 'gift', msgId: '2', method: 'WebcastGiftMessage', user, toUser: user,
    giftId: '7', giftName: 'Rose', repeatCount: 3, diamondCount: 1,
    streakable: true, repeatEnd: false, comboCount: 3, groupId: '9',
  } as const;
  feed.push('1', social);
  feed.push('1', gift);
  expect(sent).toEqual([]);
  feed.push('1', { ...social, action: 1 });
  feed.push('1', { ...gift, repeatEnd: true });
  expect(sent).toEqual(['follow', 'gift']);
  feed.close();
});

test('test delivery uses the selected plugin template and rejects invalid settings', () => {
  const settings = defaults();
  settings.follow.message = 'Hi {name}';
  expect(stageSignal(settings, 'follow')).toEqual({ kind: 'test', signal: 'follow', text: 'Hi Luna' });
  settings.follow.message = ' ';
  expect(stageSignal(settings, 'follow')).toBeUndefined();
});

function listener(connected: Ref<boolean>, publish: Parameters<typeof useStageAlerts>[2]) {
  const scope = effectScope();
  const failed = vi.fn();
  const alerts = scope.run(() => useStageAlerts(ref('en' as const), connected, publish, failed));
  if (!alerts) throw new Error('Missing stage listener');
  alerts.trigger.value = 'chat';
  return { alerts, failed, scope };
}

test('a burst keeps only the newest pending alert and disconnect cancels pending work', async () => {
  vi.useFakeTimers();
  const publish = vi.fn<Parameters<typeof useStageAlerts>[2]>().mockResolvedValue(undefined);
  const connected = ref(true);
  const { alerts, scope } = listener(connected, publish);
  const duration = defaults().chat.seconds * 1000;
  try {
    alerts.observe('1', { ...chat, msgId: '1' });
    expect(publish).not.toHaveBeenCalled();
    alerts.listening.value = true;
    alerts.observe('1', chat);
    alerts.observe('1', { ...chat, comment: 'skip', msgId: '23' });
    alerts.observe('1', { ...chat, comment: 'newest', msgId: '24' });
    expect(publish).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(duration);
    expect(publish).toHaveBeenCalledTimes(2);
    expect(publish.mock.calls[1]?.[0].text).toBe('Ana: newest');
    alerts.observe('1', { ...chat, msgId: '25' });
    connected.value = false;
    expect(alerts.listening.value).toBe(false);
    expect(publish.mock.calls[1]?.[1].aborted).toBe(true);
    await vi.advanceTimersByTimeAsync(duration);
    expect(publish).toHaveBeenCalledTimes(2);
  } finally {
    scope.stop();
    vi.useRealTimers();
  }
});

test('failed delivery disables the listener and never retries uncertain events', async () => {
  const publish = vi.fn().mockRejectedValue(new Error('offline'));
  const { alerts, failed, scope } = listener(ref(true), publish);
  try {
    alerts.listening.value = true;
    alerts.observe('1', chat);
    await Promise.resolve();
    expect(failed).toHaveBeenCalledOnce();
    expect(alerts.listening.value).toBe(false);
    alerts.listening.value = true;
    alerts.observe('1', chat);
    expect(publish).toHaveBeenCalledOnce();
    alerts.message.value = 'Changed';
    expect(alerts.listening.value).toBe(false);
  } finally {
    scope.stop();
  }
});
