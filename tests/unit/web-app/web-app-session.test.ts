import { flushPromises } from '@vue/test-utils';
import { afterEach, expect, test, vi } from 'vitest';

import { mountWithPlugins } from '@/shared/lib/testing/mount.ts';
import type { WebLiveEvent, WebLiveSession } from '@/web-app/api/live-client.ts';
import { installWorkspace } from '@/web-app/workspace.ts';
import WebApp from '@/web-app/WebApp.vue';

const live = vi.hoisted(() => ({
  connectWebLive: vi.fn(),
}));

vi.mock('@/web-app/api/live-client.ts', () => live);

const sessionKey = 'tiktools-web-session';

function json(body: unknown, status = 200): Response {
  return Response.json(body, { status });
}

function requestUrl(input: RequestInfo | URL): string {
  if (typeof input === 'string') return input;
  if (input instanceof URL) return input.href;
  return input.url;
}

function fakeLiveSession(): WebLiveSession {
  return {
    close() { /* The controller closes replaced sessions. */ },
    setCloseHandler() { /* Close handling is covered by live-session tests. */ },
  };
}

afterEach(() => {
  sessionStorage.clear();
  document.documentElement.removeAttribute('data-reduced-motion');
  vi.unstubAllGlobals();
  live.connectWebLive.mockReset();
});

test('a late document list from a reset session never restores stale account data', async () => {
  sessionStorage.setItem(sessionKey, 'saved-token');
  const documents = Promise.withResolvers<Response>();
  vi.stubGlobal('fetch', async (input: RequestInfo | URL) => {
    const url = requestUrl(input);
    if (url.endsWith('/v1/documents')) return documents.promise;
    if (url.endsWith('/v1/catalog')) return json({ error: 'unavailable' }, 500);
    return json({}, 404);
  });
  const wrapper = mountWithPlugins(WebApp, { global: { plugins: [installWorkspace] } });
  await flushPromises();
  expect(wrapper.text()).toContain('Sign in');
  documents.resolve(json([{
    id: 'stale-account',
    revision: 7,
    document: { schema: 'preferences/v1', theme: 'light', reduced_motion: true },
  }]));
  await flushPromises();
  expect(wrapper.text()).not.toContain('stale-account');
  expect(wrapper.text()).not.toContain('Preferences');
  expect(wrapper.find('input[type="checkbox"]').exists()).toBe(false);
  wrapper.unmount();
});

test('reduced motion paints the document when toggled and when restored from preferences', async () => {
  sessionStorage.setItem(sessionKey, 'saved-token');
  vi.stubGlobal('fetch', async (input: RequestInfo | URL) => {
    const url = requestUrl(input);
    if (url.endsWith('/v1/documents')) {
      return json([{
        id: 'preferences',
        revision: 2,
        document: { schema: 'preferences/v1', theme: 'dark', reduced_motion: true },
      }]);
    }
    if (url.endsWith('/v1/catalog')) return json([]);
    return json({}, 404);
  });
  const wrapper = mountWithPlugins(WebApp, { global: { plugins: [installWorkspace] } });
  await flushPromises();
  expect(document.documentElement.hasAttribute('data-reduced-motion')).toBe(true);
  await wrapper.get('a[href="/settings"]').trigger('click');
  await flushPromises();
  await wrapper.get('input[type="checkbox"]').setValue(false);
  expect(document.documentElement.hasAttribute('data-reduced-motion')).toBe(false);
  await wrapper.get('input[type="checkbox"]').setValue(true);
  expect(document.documentElement.hasAttribute('data-reduced-motion')).toBe(true);
  wrapper.unmount();
});

test('replacing a LIVE channel clears the previous creator feed before the new session starts', async () => {
  sessionStorage.setItem(sessionKey, 'saved-token');
  vi.stubGlobal('fetch', async (input: RequestInfo | URL) => {
    const url = requestUrl(input);
    if (url.endsWith('/v1/documents')) return json([]);
    if (url.endsWith('/v1/catalog')) return json([]);
    return json({}, 404);
  });
  live.connectWebLive.mockImplementation(async (
    _client: unknown,
    handle: string,
    _signal: AbortSignal,
    onRoom: (room: string) => void,
    onEvents: (room: string, event: WebLiveEvent) => void,
  ) => {
    onRoom(handle);
    onEvents(handle, {
      type: 'chat', msgId: '10', user: { uniqueId: 'user', nickname: 'User' },
      isHistory: false, comment: handle + '-hello',
    });
    return fakeLiveSession();
  });
  const wrapper = mountWithPlugins(WebApp, { global: { plugins: [installWorkspace] } });
  await flushPromises();
  await wrapper.get('input[aria-label="Creator handle"]').setValue('creator_a');
  await wrapper.get('.web-live form').trigger('submit');
  await flushPromises();
  expect(wrapper.text()).toContain('creator_a-hello');
  await wrapper.get('a[href="/connections"]').trigger('click');
  await flushPromises();
  const field = wrapper.get('input[aria-label="Creator handle"]');
  await field.setValue('@');
  await wrapper.get('.web-live form').trigger('submit');
  expect(wrapper.text()).toContain('Check the creator handle');
  await field.setValue('@Creator_A');
  await wrapper.get('.web-live form').trigger('submit');
  await flushPromises();
  expect(live.connectWebLive).toHaveBeenCalledTimes(1);
  expect(wrapper.text()).toContain('creator_a-hello');
  await wrapper.get('a[href="/connections"]').trigger('click');
  await flushPromises();
  await wrapper.get('input[aria-label="Creator handle"]').setValue('creator_b');
  await wrapper.get('.web-live form').trigger('submit');
  await flushPromises();
  expect(wrapper.text()).toContain('creator_b-hello');
  expect(wrapper.text()).not.toContain('creator_a-hello');
  wrapper.unmount();
});
