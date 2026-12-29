import { describe, expect, test, vi } from 'vitest';
import type { WebLiveSession } from '@/web-app/api/live-client.ts';
import { createLiveSessionController } from '@/web-app/live-session.ts';

function fakeSession() {
  let closeHandler: ((reason?: string) => void) | null = null;
  let closed = false;
  const session: WebLiveSession = {
    close() { closed = true; },
    setCloseHandler(handler) { closeHandler = handler; },
  };
  return {
    session,
    closed: () => closed,
    drop(reason = 'gone') { closeHandler?.(reason); },
  };
}

describe('web LIVE session controller', () => {
  test('closes a connect that finishes after disconnect', async () => {
    const live = createLiveSessionController();
    const pending = fakeSession();
    let release: (() => void) | undefined;
    const opened = live.connect(
      () => new Promise(resolve => {
        release = () => resolve(pending.session);
      }),
      () => undefined,
    );
    live.disconnect();
    release?.();
    expect(await opened).toBe(false);
    expect(pending.closed()).toBe(true);
  });

  test('clears the active session when the relay closes', async () => {
    const live = createLiveSessionController();
    const current = fakeSession();
    let closed = false;
    expect(await live.connect(async () => current.session, () => { closed = true; })).toBe(true);
    current.drop();
    expect(closed).toBe(true);
  });
});

test('a replacement channel invalidates pending events from the old connection', async () => {
  const live = createLiveSessionController();
  const first = fakeSession();
  const second = fakeSession();
  const deliveries: string[] = [];
  let deliver = () => {};
  await live.connect(async active => {
    deliver = () => {
      if (active()) deliveries.push('first');
    };
    return first.session;
  }, () => undefined);
  deliver();
  await live.connect(async () => second.session, () => undefined);
  deliver();
  expect(deliveries).toEqual(['first']);
  expect(first.closed()).toBe(true);
  live.disconnect();
});

test('opted-in streams recover after a timeout but stop on revocation and manual disconnect', async () => {
  vi.useFakeTimers();
  try {
    const live = createLiveSessionController();
    const stream = fakeSession();
    const open = vi.fn(async () => stream.session);
    const closed = vi.fn();
    const retry = vi.fn(() => true);
    await live.connect(open, closed, retry);
    stream.drop('timeout');
    await vi.runAllTimersAsync();
    expect(open).toHaveBeenCalledTimes(2);
    expect(retry).toHaveBeenCalledTimes(2);
    stream.drop('revoked');
    await vi.runAllTimersAsync();
    expect(closed).toHaveBeenCalledWith('revoked');
    await live.connect(open, closed, retry);
    stream.drop('interrupted');
    live.disconnect();
    await vi.runAllTimersAsync();
    expect(open).toHaveBeenCalledTimes(3);
  } finally {
    vi.useRealTimers();
  }
});

test('turning reconnect off during backoff stops the queued attempt', async () => {
  vi.useFakeTimers();
  try {
    const live = createLiveSessionController();
    const stream = fakeSession();
    const open = vi.fn(async () => stream.session);
    const closed = vi.fn();
    let enabled = true;
    await live.connect(open, closed, () => enabled);
    stream.drop('interrupted');
    enabled = false;
    await vi.runAllTimersAsync();
    expect(open).toHaveBeenCalledOnce();
    expect(closed).toHaveBeenCalledWith('interrupted');
  } finally {
    vi.useRealTimers();
  }
});
