import { expect, test } from 'bun:test';
import { checkWebAppPreflight } from '@repo/scripts/dev/web-app-preflight.ts';
import { siteConfig } from '@repo/scripts/lib/site-config.ts';
import { DEFAULT_WEB_BACKEND_ORIGIN } from '@/web-app/origins.ts';

const backend = 'http://127.0.0.1:4180';
const site = 'http://127.0.0.1:4175';
const local = ['--backend', backend, '--site', site];
const pages = siteConfig({}).origin;
const livePath = '/v1/live/tiktok';

function allowed(origin: string) {
  return new Response(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': 'GET, POST ,DELETE',
      'Access-Control-Allow-Headers': 'Content-Type, AUTHORIZATION',
    },
  });
}

test('the Pages check sends only preflights and one bodyless, unauthenticated LIVE probe', async () => {
  const calls: { url: URL, init: RequestInit, headers: Headers }[] = [];
  await checkWebAppPreflight(['--public'], async (url, init) => {
    const headers = new Headers(init.headers);
    calls.push({ url: new URL(url), init, headers });
    if (init.method === 'POST') {
      return new Response(null, { status: 401, headers: { 'Access-Control-Allow-Origin': pages } });
    }
    return headers.get('origin') === pages ? allowed(pages) : new Response(null, { status: 403 });
  });

  for (const { url, init, headers } of calls) {
    expect(url.origin).toBe(DEFAULT_WEB_BACKEND_ORIGIN);
    expect(init).toMatchObject({ credentials: 'omit', redirect: 'error', cache: 'no-store' });
    expect(init.body).toBeUndefined();
    expect(headers.has('authorization')).toBe(false);
    expect(headers.has('cookie')).toBe(false);
  }
  const live = calls.pop();
  expect(live?.init.method).toBe('POST');
  expect(live?.url.href).toBe(DEFAULT_WEB_BACKEND_ORIGIN + livePath);
  expect(live?.headers.get('origin')).toBe(pages);
  expect(live?.headers.get('content-type')).toBe('application/json');
  expect(calls.every(call => call.init.method === 'OPTIONS')).toBe(true);
  const authorized = 'authorization, content-type';
  expect(calls.map(call => [
    call.headers.get('access-control-request-method'),
    call.url.pathname,
    call.headers.get('access-control-request-headers'),
    call.headers.get('origin') === pages,
  ])).toEqual([
    ['POST', '/v1/register', 'content-type', true],
    ['POST', '/v1/session', 'content-type', true],
    ['GET', '/v1/documents', authorized, true],
    ['GET', '/v1/catalog', authorized, true],
    ['POST', livePath, authorized, true],
    ['DELETE', '/v1/session', authorized, true],
    ['POST', '/v1/session', 'content-type', false],
    ['POST', '/v1/register', 'content-type', false],
    ['POST', livePath, authorized, false],
  ]);
});

test('the local LIVE probe requires a readable HTTP 401 before channel validation', async () => {
  for (const [status, origin, reason] of [
    [200, site, 'expected HTTP 401, received 200'],
    [400, site, 'expected HTTP 401, received 400'],
    [401, '*', 'unexpected Access-Control-Allow-Origin'],
  ] as const) {
    const check = checkWebAppPreflight(local, async (url, init) => {
      if (init.method === 'POST') {
        expect(url).toBe(backend + livePath);
        expect(init.body).toBeUndefined();
        return new Response('private', { status, headers: { 'Access-Control-Allow-Origin': origin } });
      }
      return new Headers(init.headers).get('origin') === site ? allowed(site) : new Response(null, { status: 403 });
    });
    await expect(check).rejects.toThrow(reason);
  }
});

test('loopback checks require an explicit rejection of unlisted origins', async () => {
  const check = checkWebAppPreflight(local, async url => {
    if (new URL(url).origin !== backend) throw new Error('wrong backend');
    return allowed(site);
  });
  await expect(check).rejects.toThrow('unlisted origin');

  const reflected = checkWebAppPreflight(local, async (_url, init) => {
    if (new Headers(init.headers).get('origin') === site) return allowed(site);
    return new Response(null, { status: 403, headers: { 'Access-Control-Allow-Origin': '*' } });
  });
  await expect(reflected).rejects.toThrow('unexpected Access-Control-Allow-Origin');
});

test('invalid arguments never send a request or print rejected URL input', async () => {
  let calls = 0;
  for (const args of [
    [],
    ['--backend', 'https://bad.invalid', '--site', site],
    ['--backend', backend, '--site', 'http://127.0.0.1:4175/?private'],
    ['--backend', 'http://user@127.0.0.1:4180', '--site', site],
    ['--backend', backend, '--site', backend],
    ['--public', '--site', site],
  ]) {
    const check = checkWebAppPreflight(args, async () => {
      calls += 1;
      return allowed(site);
    });
    await expect(check).rejects.toThrow(/^Usage: [^?@]+$/);
  }
  expect(calls).toBe(0);
});

test('preflights require the exact origin, method and every requested header', async () => {
  for (const [header, value, reason] of [
    ['Access-Control-Allow-Origin', '*', 'unexpected Access-Control-Allow-Origin'],
    ['Access-Control-Allow-Methods', 'POST, GET, delete', 'did not allow DELETE'],
    ['Access-Control-Allow-Methods', 'POST, GET', 'did not allow DELETE'],
    ['Access-Control-Allow-Headers', 'Content-Type, x-authorization', 'did not allow authorization'],
  ] as const) {
    const response = allowed(site);
    response.headers.set(header, value);
    await expect(checkWebAppPreflight(local, async () => response)).rejects.toThrow(reason);
  }
});

test('network and redirect failures omit upstream content', async () => {
  const redirect = new Response('private', { status: 302, headers: { location: 'https://private.invalid' } });
  await expect(checkWebAppPreflight(local, async () => redirect)).rejects.toThrow(/received 302$/);
  expect(redirect.bodyUsed).toBe(false);
  const failed = checkWebAppPreflight(local, async () => {
    throw new Error('private');
  });
  await expect(failed).rejects.toThrow(/^POST \/v1\/register preflight failed \(network, timeout or redirect\)$/);
});
