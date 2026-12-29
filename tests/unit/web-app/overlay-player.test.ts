import { afterEach, expect, test, vi } from 'vitest';
import { connectOverlayPlayer } from '@/web-app/api/overlay-player.ts';

const relay = 'http://127.0.0.1:4180';
const token = 'a'.repeat(64);
const id = 'stage-alerts';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test('reads named SSE alerts only for the issued document and keeps one stream across reconnects', async () => {
  const streams: EventTarget[] = [];
  const close = vi.fn();
  vi.stubGlobal('EventSource', class extends EventTarget {
    constructor(url: string) {
      super();
      expect(url).toBe(relay + '/v1/overlay-access/' + token + '/events?live=1');
      streams.push(this);
    }
    close = close;
  });
  vi.stubGlobal('fetch', async () => Response.json({ id, document: { schema: 'overlay/v1' } }));
  const receive = vi.fn();
  const player = await connectOverlayPlayer(token, relay, receive);
  const stream = streams[0];
  if (!stream) throw new Error('Missing relay stream');
  function alert(overlayId: string) {
    const data = JSON.stringify({ kind: 'test', text: 'Hello', overlay_id: overlayId });
    stream?.dispatchEvent(new MessageEvent('alert', { data }));
  }
  alert('another-overlay');
  expect(receive).not.toHaveBeenCalled();
  alert(id);
  expect(receive).toHaveBeenCalledWith({ type: 'test', text: 'Hello' });
  player?.close();
  alert(id);
  expect(receive).toHaveBeenCalledTimes(1);
  expect(close).toHaveBeenCalledTimes(1);
  expect(streams).toHaveLength(1);
});

test('retries an offline relay and server restart before subscribing once', async () => {
  vi.useFakeTimers();
  const fetch = vi.fn()
    .mockRejectedValueOnce(new TypeError('offline'))
    .mockResolvedValueOnce(new Response(null, { status: 503 }))
    .mockResolvedValueOnce(Response.json({ id, document: { schema: 'overlay/v1' } }));
  vi.stubGlobal('fetch', fetch);
  vi.stubGlobal('EventSource', class extends EventTarget { close() {} });
  const connecting = connectOverlayPlayer(token, relay, vi.fn());
  await vi.runAllTimersAsync();
  const player = await connecting;
  expect(player).not.toBeNull();
  expect(fetch).toHaveBeenCalledTimes(3);
  player?.close();
});

test('never retries a revoked token', async () => {
  const fetch = vi.fn().mockResolvedValue(new Response(null, { status: 403 }));
  vi.stubGlobal('fetch', fetch);
  expect(await connectOverlayPlayer(token, relay, vi.fn())).toBeNull();
  expect(fetch).toHaveBeenCalledTimes(1);
});

test('never retries an unauthorized overlay token', async () => {
  const fetch = vi.fn().mockResolvedValue(new Response(null, { status: 401 }));
  vi.stubGlobal('fetch', fetch);
  expect(await connectOverlayPlayer(token, relay, vi.fn())).toBeNull();
  expect(fetch).toHaveBeenCalledTimes(1);
});

test('never retries a missing overlay token', async () => {
  const fetch = vi.fn().mockResolvedValue(new Response(null, { status: 404 }));
  vi.stubGlobal('fetch', fetch);
  expect(await connectOverlayPlayer(token, relay, vi.fn())).toBeNull();
  expect(fetch).toHaveBeenCalledTimes(1);
});

test('closing the source during startup cancels pending retries', async () => {
  vi.useFakeTimers();
  const controller = new AbortController();
  const fetch = vi.fn().mockRejectedValue(new TypeError('offline'));
  vi.stubGlobal('fetch', fetch);
  const connecting = connectOverlayPlayer(token, relay, vi.fn(), controller.signal);
  await vi.advanceTimersByTimeAsync(0);
  controller.abort();
  expect(await connecting).toBeNull();
  expect(vi.getTimerCount()).toBe(0);
  expect(fetch).toHaveBeenCalledTimes(1);
});

test('aborting the player releases its event stream even before the host closes it', async () => {
  const close = vi.fn();
  vi.stubGlobal('EventSource', class extends EventTarget { close = close; });
  vi.stubGlobal('fetch', async () => Response.json({ id, document: { schema: 'overlay/v1' } }));
  const controller = new AbortController();
  const player = await connectOverlayPlayer(token, relay, vi.fn(), controller.signal);
  controller.abort();
  expect(close).toHaveBeenCalledTimes(1);
  player?.close();
  expect(close).toHaveBeenCalledTimes(1);
});
