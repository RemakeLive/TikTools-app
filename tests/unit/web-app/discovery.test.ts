import { flushPromises } from '@vue/test-utils';
import { afterEach, expect, test, vi } from 'vitest';

import { createDiscoveryState } from '@/entities/live-room/model/discovery-state.ts';
import { WebBackendClient } from '@/web-app/api/backend-client.ts';
import { validLiveHandle, webLiveDiscovery } from '@/web-app/api/discovery.ts';

const client = new WebBackendClient('http://127.0.0.1:4180');
const room = { uniqueId: 'creator_one', roomId: '7100000000000000123', title: '', nickname: '', viewers: 0 };
const request = { keyword: '@creator_one', offset: 0, limit: 20 };
const discover = webLiveDiscovery(client);

afterEach(() => {
  vi.unstubAllGlobals();
  client.setSession(undefined);
});

test('public discovery authenticates only to the account backend and preserves string room IDs', async () => {
  const fetch = vi.fn().mockResolvedValue(Response.json({ rooms: [room], nextOffset: 20 }));
  vi.stubGlobal('fetch', fetch);
  const controller = new AbortController();
  await expect(discover(request, controller.signal)).rejects.toMatchObject({ status: 401 });
  expect(fetch).not.toHaveBeenCalled();
  client.setSession('unit-test');
  const result = await discover(request, controller.signal);
  expect(fetch).toHaveBeenCalledWith(client.origin + '/v1/live/tiktok/search', expect.objectContaining({
    method: 'POST',
    credentials: 'omit',
    redirect: 'error',
    cache: 'no-store',
    headers: { authorization: 'Bearer unit-test', 'content-type': 'application/json' },
    body: JSON.stringify({ keyword: request.keyword, offset: 0 }),
  }));
  expect(result).toMatchObject({ rooms: [room], nextOffset: 20 });
});

test('the explorer reports a throttled search and cancels requests when the user leaves', async () => {
  client.setSession('unit-test');
  const pending = Promise.withResolvers<Response>();
  let signal: AbortSignal | null | undefined;
  const fetch = vi.fn().mockResolvedValueOnce(new Response('', { status: 429 }));
  fetch.mockImplementationOnce((_input: unknown, init: RequestInit) => {
    signal = init.signal;
    return pending.promise;
  });
  vi.stubGlobal('fetch', fetch);
  const discovery = createDiscoveryState(discover);
  discovery.refresh();
  await flushPromises();
  expect(discovery.status.value).toBe('rate_limited');
  discovery.refresh();
  discovery.dispose();
  expect(signal?.aborted).toBe(true);
  pending.resolve(Response.json({ rooms: [room] }));
  await flushPromises();
  expect(discovery.rooms.value).toHaveLength(0);
});

test('discovery rejects malformed rooms, repeated cursors and the local channel outside loopback', async () => {
  expect(validLiveHandle('local-test', client.origin)).toBe(true);
  expect(validLiveHandle('local-test', 'https://example.org')).toBe(false);
  client.setSession('unit-test');
  const fetch = vi.fn()
    .mockResolvedValueOnce(Response.json({ rooms: [{ ...room, roomId: 1 }] }))
    .mockResolvedValueOnce(Response.json({ rooms: [room], nextOffset: 0 }));
  vi.stubGlobal('fetch', fetch);
  const signal = new AbortController().signal;
  await expect(discover(request, signal)).rejects.toThrow('Unexpected LIVE discovery response');
  await expect(discover(request, signal)).rejects.toThrow('Unexpected LIVE discovery response');
});
