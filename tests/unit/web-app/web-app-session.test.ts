import { flushPromises } from '@vue/test-utils';
import { afterEach, expect, test, vi } from 'vitest';

import { appStorage, configureAppStorage } from '@/shared/lib/app-storage.ts';
import { VIEW_STATE_STORAGE_KEY } from '@/shared/lib/view-state.ts';
import { mountWithPlugins } from '@/shared/lib/testing/mount.ts';
import type { WebLiveEvent, WebLiveSession } from '@/web-app/api/live-client.ts';
import { createMemoryHistory } from 'vue-router';
import { createApp } from 'vue';
import { useLocaleStore } from '@/shared/i18n/locale-store.ts';
import { createPinia } from 'pinia';
import type { App } from 'vue';
import { createAppRouter } from '@/app/router/router.ts';
import { controlClientKey } from '@/shared/api/use-control-client.ts';
import { configureHostedWorkspace, createHostedClient } from '@/web-app/workspace.ts';
import WebApp from '@/web-app/WebApp.vue';

const live = vi.hoisted(() => ({
  connectWebLive: vi.fn(),
}));

vi.mock('@/web-app/api/live-client.ts', () => live);

const sessionKey = 'tiktools-web-session';

function installWorkspace(app: App): void {
  const client = createHostedClient();
  configureHostedWorkspace(app);
  const router = createAppRouter(createMemoryHistory());
  app.use(createPinia()).use(router).provide(controlClientKey, client);
  app.onUnmount(() => {
    client.detach();
    router.options.history.destroy();
  });
}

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
  // The router imports both pages lazily after session restoration.
  await flushPromises();
  await vi.dynamicImportSettled();
  await vi.waitFor(() => expect(wrapper.find('.connections-page').exists()).toBe(true));
  expect(document.documentElement.hasAttribute('data-reduced-motion')).toBe(true);
  await wrapper.get('a[href="/settings"]').trigger('click');
  await vi.dynamicImportSettled();
  await vi.waitFor(() => expect(wrapper.find('#settings-motion').exists()).toBe(true));
  await wrapper.get('#settings-motion').setValue(false);
  expect(document.documentElement.hasAttribute('data-reduced-motion')).toBe(false);
  await wrapper.get('#settings-motion').setValue(true);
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
  await vi.waitFor(() => expect(wrapper.find('#live-handle').exists()).toBe(true));
  await wrapper.get('#live-handle').setValue('@');
  await wrapper.get('.web-live form').trigger('submit');
  expect(wrapper.text()).toContain('Check the creator handle');
  await wrapper.get('#live-handle').setValue('creator_a');
  await wrapper.get('.web-live form').trigger('submit');
  await vi.waitFor(() => expect(wrapper.text()).toContain('creator_a-hello'));
  await wrapper.get('a[href="/connections"]').trigger('click');
  await vi.waitFor(() => expect(wrapper.find('.web-live').exists()).toBe(true));
  expect(live.connectWebLive).toHaveBeenCalledTimes(1);
  const disconnect = wrapper.findAll('.web-live button').find(button => button.text() === 'Disconnect');
  if (!disconnect) throw new Error('Expected connected controls');
  await disconnect.trigger('click');
  await wrapper.get('#live-handle').setValue('creator_b');
  await wrapper.get('.web-live form').trigger('submit');
  await vi.waitFor(() => expect(wrapper.text()).toContain('creator_b-hello'));
  expect(wrapper.text()).not.toContain('creator_a-hello');
  wrapper.unmount();
});

test('the hosted app changes language without staging desktop preferences', async () => {
  const client = createHostedClient();
  const call = vi.spyOn(client, 'call');
  const app = createApp({ render: () => null });
  const pinia = createPinia();
  app.use(pinia).provide(controlClientKey, client);
  configureHostedWorkspace(app);
  app.mount(document.createElement('div'));
  const store = useLocaleStore(pinia);
  const original = store.locale;
  const next = original === 'en' ? 'es' : 'en';
  try {
    await store.setLocale(next);
    expect(store.locale).toBe(next);
    expect(call).not.toHaveBeenCalled();
  } finally {
    await store.setLocale(original);
    app.unmount();
    configureAppStorage(undefined);
    client.detach();
  }
});

test('closing the hosted app keeps the last viewer search out of browser storage', async () => {
  sessionStorage.setItem(sessionKey, 'saved-token');
  vi.stubGlobal('fetch', async (input: RequestInfo | URL) => {
    const url = requestUrl(input);
    if (url.endsWith('/v1/documents') || url.endsWith('/v1/catalog')) return json([]);
    return json({}, 404);
  });
  const initial = localStorage.getItem(VIEW_STATE_STORAGE_KEY);
  const wrapper = mountWithPlugins(WebApp, { global: { plugins: [installWorkspace] } });
  await vi.waitFor(() => expect(wrapper.find('#live-handle').exists()).toBe(true));
  await wrapper.get('a[href="/points"]').trigger('click');
  const search = '.points-leaderboard input[type="search"]';
  await vi.waitFor(() => expect(wrapper.find(search).exists()).toBe(true));
  await wrapper.get(search).setValue('private-viewer');
  expect(appStorage()).not.toBe(localStorage);
  wrapper.unmount();
  expect(localStorage.getItem(VIEW_STATE_STORAGE_KEY)).toBe(initial);
  expect(appStorage()).toBe(localStorage);
});

test('selecting Kick clears TikTok results and connects a guest without opening the consent window', async () => {
  sessionStorage.setItem(sessionKey, 'saved-token');
  vi.stubGlobal('fetch', async (input: RequestInfo | URL) => {
    const url = requestUrl(input);
    if (url.endsWith('/v1/documents') || url.endsWith('/v1/catalog')) return json([]);
    if (url.endsWith('/v1/live/tiktok/search')) {
      return json({ rooms: [{ uniqueId: 'tiktok_demo', roomId: '18', nickname: 'Tiktok demo', title: '', viewers: 2 }] });
    }
    if (url.endsWith('/v1/live/kick/authorize')) return json({ uniqueId: null });
    if (url.endsWith('/v1/live/kick/feed')) return json({ channels: [{ uniqueId: 'kick-demo', nickname: 'Kick demo', viewerCount: 9 }] });
    return json({}, 404);
  });
  const open = vi.fn();
  vi.stubGlobal('open', open);
  live.connectWebLive.mockResolvedValue(fakeLiveSession());
  const wrapper = mountWithPlugins(WebApp, { global: { plugins: [installWorkspace] } });
  try {
    await vi.waitFor(() => expect(wrapper.text()).toContain('tiktok_demo'));
    const kick = wrapper.findAll('.web-live button').find(button => button.text() === 'Kick');
    if (!kick) throw new Error('Expected Kick platform control');
    await wrapper.get('#live-handle').setValue('@tiktok_demo');
    await kick.trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('kick-demo'));
    expect(wrapper.get<HTMLInputElement>('#live-handle').element.value).toBe('');
    expect(wrapper.text()).not.toContain('tiktok_demo');
    await wrapper.get('#live-handle').setValue('@Kick-Demo');
    await wrapper.get('.web-live form').trigger('submit');
    expect(live.connectWebLive).toHaveBeenCalledWith(
      expect.anything(), 'kick-demo', expect.anything(), expect.any(Function), expect.any(Function), 'kick',
    );
    expect(open).not.toHaveBeenCalled();
  } finally {
    wrapper.unmount();
  }
});
