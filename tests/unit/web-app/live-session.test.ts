import { describe, expect, test } from 'vitest';
import type { LiveRelaySession } from '@demo/runtime/live-relay.ts';
import { createLiveSessionController } from '@/web-app/live-session.ts';

function fakeSession() {
  let closeHandler: ((code: number, reason: string) => void) | null = null;
  let closed = false;
  const session: LiveRelaySession = {
    roomId: '1',
    snapshot: null,
    stats: () => ({ messages: 0, bytes: 0, acks: 0, decodeErrors: 0 }),
    close() { closed = true; },
    setCloseHandler(handler) { closeHandler = handler; },
  };
  return {
    session,
    closed: () => closed,
    drop() { closeHandler?.(1006, 'gone'); },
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
