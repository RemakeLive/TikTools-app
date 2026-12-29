import { afterEach, expect, test, vi } from 'vitest';
import { WebBackendClient } from '@/web-app/api/backend-client.ts';
import { webLiveDiscovery } from '@/web-app/api/discovery.ts';
import { authorizeKick } from '@/web-app/api/kick.ts';
import { connectWebLive } from '@/web-app/api/live-client.ts';
import { createStageFeed } from '@/web-app/stage-live.ts';

const client = new WebBackendClient('http://127.0.0.1:4180');
const room = 'kick:20';
const slug = 'test-channel';
const user = { uniqueId: 'kick:15', nickname: 'Test' };
const row = { user, msgId: 'message-1', isHistory: false, type: 'chat', comment: 'Hello' };

afterEach(() => {
  vi.unstubAllGlobals();
  client.setSession(undefined);
});

function stream(roomId: string, events: unknown[]) {
  const body = [
    { type: 'connected', roomId },
    ...events.map(event => ({ type: 'event', event })),
    { type: 'closed' },
  ].map(frame => JSON.stringify(frame) + '\n').join('');
  return new Response(body, { headers: { 'content-type': 'application/x-ndjson' } });
}

test('the Kick relay forwards only distinct live chat, follow and gift alerts to Stage', async () => {
  client.setSession('studio-session');
  const request = vi.fn().mockResolvedValue(stream(room, [
    row, row,
    { ...row, isHistory: true, msgId: 'history' },
    { ...row, msgId: 'other', user: { uniqueId: 'other-site' } },
    { ...row, type: 'social', action: 1, msgId: 'follow-id' },
    { ...row, type: 'gift', giftName: 'Subscription', repeatCount: 2, msgId: 'gift-id' },
  ]));
  vi.stubGlobal('fetch', request);
  const alerts: string[] = [];
  const stage = createStageFeed(value => alerts.push(value.name));
  const start = vi.fn();
  const closed = Promise.withResolvers<void>();
  const session = await connectWebLive(client, slug, new AbortController().signal, start, stage.push, 'kick');
  session.setCloseHandler(() => closed.resolve());
  await closed.promise;
  stage.close();
  expect(start).toHaveBeenCalledWith(room);
  expect(alerts).toEqual(['chat', 'follow', 'gift']);
  expect(request).toHaveBeenCalledWith(client.origin + '/v1/live/kick', expect.objectContaining({
    method: 'POST', redirect: 'error', credentials: 'omit', body: JSON.stringify({ uniqueId: slug }),
    headers: { authorization: 'Bearer studio-session', 'content-type': 'application/json' },
  }));
});

test('a Kick request rejects another provider’s room before announcing a connection', async () => {
  client.setSession('studio-session');
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(stream('20', [row])));
  const start = vi.fn();
  await expect(connectWebLive(client, slug, new AbortController().signal, start, vi.fn(), 'kick')).rejects.toThrow();
  expect(start).not.toHaveBeenCalled();
});

test('Kick discovery searches a bounded snapshot without sending the query to TikTok', async () => {
  client.setSession('studio-session');
  const request = vi.fn().mockResolvedValue(Response.json({
    channels: [{ uniqueId: slug, nickname: 'Example', viewerCount: 50 }, { uniqueId: 'other', nickname: 'Other', viewerCount: 0 }],
  }));
  vi.stubGlobal('fetch', request);
  const discover = webLiveDiscovery(client, () => 'kick');
  const result = await discover({ keyword: '@Test-', offset: 0, limit: 20 }, new AbortController().signal);
  expect(result.rooms).toEqual([{ uniqueId: slug, nickname: 'Example', roomId: '', title: '', viewers: 50 }]);
  expect(request).toHaveBeenCalledWith(client.origin + '/v1/live/kick/feed', expect.objectContaining({ method: 'GET' }));
});

test('only the backend from the active consent popup can return the matching OAuth state', async () => {
  client.setSession('studio-session');
  const code = 'one-time';
  const state = 'bound-state';
  const url = 'https://id.kick.com/oauth/authorize?state=' + state;
  const request = vi.fn().mockResolvedValueOnce(Response.json({ url })).mockResolvedValueOnce(Response.json({ uniqueId: slug }));
  vi.stubGlobal('fetch', request);
  const replace = vi.fn();
  const close = vi.fn();
  const popup = { location: { replace }, close };
  vi.stubGlobal('open', () => popup);
  const operation = authorizeKick(client, new AbortController().signal);
  await vi.waitFor(() => expect(replace).toHaveBeenCalledWith(url));
  const send = (origin: string, source: object, received: string) => {
    const data = { type: 'kick-oauth', code, state: received };
    const message = new MessageEvent('message', { origin, data });
    Object.defineProperty(message, 'source', { value: source });
    window.dispatchEvent(message);
  };
  send('https://other.example', popup, state);
  send(client.origin, window, state);
  send(client.origin, popup, 'wrong');
  await Promise.resolve();
  expect(request).toHaveBeenCalledTimes(1);
  send(client.origin, popup, state);
  await expect(operation).resolves.toBe(slug);
  expect(request).toHaveBeenLastCalledWith(client.origin + '/v1/live/kick/finish', expect.objectContaining({
    method: 'POST', body: JSON.stringify({ code, state }),
  }));
  expect(close).toHaveBeenCalledOnce();
});

test('a redirect outside Kick never receives the popup', async () => {
  client.setSession('studio-session');
  const url = 'https://id.kick.com.example/oauth/authorize?state=invalid';
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ url })));
  const replace = vi.fn();
  const close = vi.fn();
  vi.stubGlobal('open', () => ({ location: { replace }, close }));
  await expect(authorizeKick(client, new AbortController().signal)).rejects.toThrow();
  expect(replace).not.toHaveBeenCalled();
  expect(close).toHaveBeenCalledOnce();
});
