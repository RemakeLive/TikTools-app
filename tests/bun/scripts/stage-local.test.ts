import { expect, test } from 'bun:test';
import { defaults, pluginId, stageDocument } from '@tiktools/stage-alerts';
import { connectOverlay, localSource, type OverlaySignal } from '@tiktools/overlay-sdk';
import { captionDocument } from '@/web-app/caption-document.ts';
import { firstProject, firstCaption } from '@/web-app/stage-target.ts';
import { stageSignal } from '@/web-app/stage-live.ts';
import { EVENT_KIND } from '@tests/shared/events.ts';
import { TOPIC } from '@tests/shared/topics.ts';
import { forwardEvents, stageConfig, startLocalStage } from '@repo/scripts/dev/stage-local.ts';

const settings = { ...defaults(), document: firstProject };
const overlay = stageDocument(settings);

test('the local Stage player accepts portable and web exports but rejects other records', () => {
  const caption = captionDocument({ ...defaults(), document: firstCaption });
  const download = { document: caption, id: firstCaption, revision: 1 };
  expect(stageConfig(overlay)?.settings).toEqual(settings);
  expect(stageConfig(download, 'chat')?.settings.document).toBe(firstCaption);
  expect(stageConfig({ ...download, id: firstProject })).toBeUndefined();
  expect(stageConfig({ ...overlay, schema: 'unknown' })).toBeUndefined();
  expect(stageConfig(overlay, 'other')).toBeUndefined();
});

test('a local Stage source protects settings and projects only fresh, final gift events', async () => {
  const server = await startLocalStage(overlay);
  const url = new URL(server.url);
  const key = new URLSearchParams(url.hash.slice(1)).get('key');
  const config = new URL('/settings', url);
  const headers = { Authorization: 'Bearer ' + key };
  const origin = 'https://untrusted.invalid';
  const stop = new AbortController();
  try {
    // The SDK and the player both require loopback callers with a private capability.
    const page = await fetch(url);
    expect(page.headers.get('content-security-policy')).toContain("frame-ancestors 'none';");
    expect(await page.text()).not.toContain('data-embed');
    const denied = await fetch(config, { headers: { ...headers, origin } });
    expect(denied.status).toBe(403);
    expect((await fetch(config)).status).toBe(401);
    const granted = await fetch(config, { headers });
    const { origin: gateway, settings: saved } = await granted.json();
    expect(saved).toEqual(settings);
    expect(page.headers.get('content-security-policy')).toContain("connect-src 'self' " + gateway);
    const deniedFeed = await fetch(gateway + '/v1/events', { headers: { ...headers, origin } });
    expect(deniedFeed.status).toBe(403);

    // Forward split lines and a half-complete streak through the actual SDK loopback stream.
    const incoming = Promise.withResolvers<OverlaySignal>();
    const ready = Promise.withResolvers<void>();
    const source = localSource(gateway + '/' + url.hash, status => {
      if (status === 'connected') ready.resolve();
    });
    stop.signal.addEventListener('abort', connectOverlay(source, incoming.resolve));
    await ready.promise;
    const gift = (id: string, data: object) => JSON.stringify({
      topic: TOPIC.liveEvent,
      data: { event: { type: EVENT_KIND.liveGift, id, user: { nickname: 'Luna' }, data } },
    });
    const final = gift('final', { giftName: 'Rose', streakable: true, repeatEnd: true, repeatCount: 2 });
    async function* chunks() {
      yield 'invalid\n' + gift('old', { isHistory: true }) + '\n';
      yield gift('streak', { streakable: true, repeatEnd: false }) + '\n';
      yield final.slice(0, 6);
      yield final.slice(6) + '\n';
    }
    await forwardEvents(chunks(), server.publish);
    const signal = await incoming.promise;
    expect(signal.id).toBe('final');
    expect(stageSignal(settings, 'gift', signal)?.text).toBe('Luna sent Rose');
  } finally {
    stop.abort();
    await server.close();
  }
});

test('local Stage actions accept only the plugin owner, target and projected event once', async () => {
  const desktop = defaults();
  const server = await startLocalStage(desktop, 'actions');
  const url = new URL(server.url);
  const key = new URLSearchParams(url.hash.slice(1)).get('key');
  const headers = { Authorization: 'Bearer ' + key };
  const actions = new URL('/actions', url);
  try {
    // The action stream and its settings use the same private grant.
    const origin = 'https://untrusted.invalid';
    expect((await fetch(actions)).status).toBe(401);
    expect((await fetch(actions, { headers: { ...headers, origin } })).status).toBe(403);
    const config = await fetch(new URL('/settings', url), { headers });
    expect((await config.json()).origin).toBe(url.origin);
    const response = await fetch(actions, { headers });
    if (!response.body) throw Error('Missing action stream');
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    await reader.read();

    // A desktop action must retain its resolved text and millisecond duration.
    const alert = {
      document: desktop.document, kind: 'chat', text: 'Hi {name}', durationMs: 1450, eventId: 'first',
    };
    const data = { pluginId, eventType: 'overlay.alert', event: alert };
    const frame = { topic: TOPIC.pluginEvent, data };
    server.publish({ ...frame, topic: TOPIC.liveEvent });
    server.publish({ ...frame, data: { ...data, pluginId: 'another.plugin' } });
    server.publish({ ...frame, data: { ...data, eventType: EVENT_KIND.liveChat } });
    const send = (fields: object) => server.publish({ ...frame, data: { ...data, event: { ...alert, ...fields } } });
    send({ document: 'unrelated' });
    send({ text: 'a'.repeat(513) });
    send({ durationMs: 0 });
    send({ kind: 'invalid' });
    send({ ignored: 'drop this field' });
    send({ text: 'replay' });
    send({ eventId: 'second' });
    let text = '';
    while (text.split('\n').length < 3) {
      const chunk = await reader.read();
      if (chunk.done) throw Error('Action stream ended early');
      text += chunk.value;
    }
    await reader.cancel();
    expect(text.trim().split('\n').map(line => JSON.parse(line))).toEqual([alert, { ...alert, eventId: 'second' }]);
  } finally {
    await server.close();
  }
});

test('an opted-in local iframe can render without granting its host access to settings', async () => {
  const origin = 'http://127.0.0.1:4567';
  const server = await startLocalStage(overlay, 'gift', origin);
  try {
    const url = new URL(server.url);
    const page = await fetch(url);
    expect(page.headers.get('content-security-policy')).toContain('frame-ancestors ' + origin + ';');
    expect(await page.text()).toContain('data-embed');
    const key = new URLSearchParams(url.hash.slice(1)).get('key');
    const headers = { origin, Authorization: 'Bearer ' + key };
    const response = await fetch(new URL('/settings', url), { headers });
    expect(response.status).toBe(403);
  } finally {
    await server.close();
  }
});

test.each([
  '*', 'null', 'http://example.org', 'https://*.example.org', 'https://example.org/page',
  'https://example.org; frame-ancestors *', 'https://a.example https://b.example',
])('the local renderer rejects ambiguous or unsafe embed origins like %s', async origin => {
  await expect(startLocalStage(overlay, 'chat', origin)).rejects.toThrow('trusted HTTPS origin');
});
