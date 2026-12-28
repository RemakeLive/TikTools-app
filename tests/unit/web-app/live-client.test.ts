import { afterEach, expect, test, vi } from 'vitest';
import { WebBackendClient } from '@/web-app/api/backend-client.ts';
import { connectWebLive, readObservation, type WebLiveEvent } from '@/web-app/api/live-client.ts';

const user = { uniqueId: 'ana', nickname: 'Ana' };
const row = { type: 'chat', comment: '¡Hola!', user, msgId: '12345678901234567890', isHistory: false } as const;
const client = new WebBackendClient('http://127.0.0.1:4180');

afterEach(() => {
  vi.unstubAllGlobals();
  client.setSession(undefined);
});

test('ignores history, unsupported events, missing senders and invalid message IDs', () => {
  expect(readObservation(row)).toEqual(row);
  expect(readObservation({ ...row, isHistory: true })).toBeUndefined();
  expect(readObservation({ ...row, type: 'unknown' })).toBeUndefined();
  expect(readObservation({ ...row, user: {} })).toBeUndefined();
  expect(readObservation({ ...row, msgId: '0' })).toBeUndefined();
  expect(readObservation({ ...row, type: 'social', action: 2 })).toBeUndefined();
});

test('reads partial UTF-8 and multiple lines, ignoring pings and reporting session revocation', async () => {
  const bytes = new TextEncoder().encode([
    { type: 'connected', roomId: '72' }, { type: 'ping' },
    { type: 'event', event: row }, { type: 'closed', reason: 'session-ended' },
  ].map(frame => JSON.stringify(frame) + '\n').join(''));
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      const offset = bytes.indexOf(0xc2) + 1;
      controller.enqueue(bytes.slice(0, offset));
      controller.enqueue(bytes.slice(offset));
      controller.close();
    },
  });
  const response = new Response(body, { headers: { 'content-type': 'application/x-ndjson' } });
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response));
  const closed = Promise.withResolvers<string | undefined>();
  const observed: WebLiveEvent[] = [];
  const start = vi.fn();
  client.setSession('unit-test');
  const session = await connectWebLive(client, 'creator', new AbortController().signal, start, (_, event) => {
    observed.push(event);
  });
  session.setCloseHandler(reason => closed.resolve(reason));
  expect(await closed.promise).toBe('session-ended');
  expect(start).toHaveBeenCalledWith('72');
  expect(observed).toEqual([row]);
});

test('does not try guest access without a backend account', async () => {
  const request = vi.fn();
  vi.stubGlobal('fetch', request);
  await expect(connectWebLive(client, 'creator', new AbortController().signal, vi.fn(), vi.fn()))
    .rejects.toMatchObject({ status: 401 });
  expect(request).not.toHaveBeenCalled();
});

test('rejects an oversized first frame without opening a workspace channel', async () => {
  const response = new Response('a'.repeat(65_537), { headers: { 'content-type': 'application/x-ndjson' } });
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response));
  const start = vi.fn();
  client.setSession('unit-test');
  await expect(connectWebLive(client, 'creator', new AbortController().signal, start, vi.fn())).rejects.toThrow();
  expect(start).not.toHaveBeenCalled();
});

test('a cloud response cannot deliver the previous account’s data after a session change', async () => {
  const pending = Promise.withResolvers<Response>();
  vi.stubGlobal('fetch', () => pending.promise);
  client.setSession('first');
  const operation = client.issueOverlayToken('main');
  client.setSession('next');
  pending.resolve(Response.json({ token: 'previous', id: 'source', overlay_id: 'main' }));
  await expect(operation).rejects.toThrow('account session changed');
  expect(client.sessionToken).toBe('next');
});
