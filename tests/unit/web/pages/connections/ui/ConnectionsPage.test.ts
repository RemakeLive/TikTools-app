import { translator } from '@/shared/i18n/test-message.ts';
import { enableAutoUnmount, flushPromises, type VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { nextTick } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';
import { useLiveFeedStore } from '@/entities/live-event/model/live-feed-store.ts';
import { useConnectionStore } from '@/entities/connection/model/connection-store.ts';
import type { LiveMonitorStatus } from '@/entities/connection/model/live-monitor-state.ts';
import { useCapabilityStore } from '@/entities/runtime/model/capabilities-store.ts';
import { createFakeControlClient, createStoreHarness } from '@/shared/lib/testing/fake-control-client.ts';
import { mountWithPlugins } from '@/shared/lib/testing/mount.ts';
import type { ConnectionStatus, LiveChannel } from '@/types.ts';
import type { ProviderEntry } from '@/entities/connection/model/provider-manager.ts';
import ConnectionsPage from '@/pages/connections/ui/ConnectionsPage.vue';
import { EVENT_KIND, FIXTURE_ID, RPC, TOPIC, defined } from '@tests/shared/index.ts';

const t = translator();

enableAutoUnmount(afterEach);

beforeEach(() => {
  localStorage.clear();
});

const rooms: LiveChannel[] = [
  { uniqueId: 'luna', roomId: '1', nickname: 'Luna', title: 'Late night chill', viewers: 1520 },
  { uniqueId: 'mango', roomId: '2', nickname: 'Mango', title: '', viewers: 0 },
];

async function mountPage(
  status: ConnectionStatus = 'idle',
  announce: string[] = [],
  providers: ProviderEntry[] = [],
  failConnection = false,
  desktopOwner = true,
) {
  const { client, calls, emitTopic } = createFakeControlClient((method) => {
    if (method === RPC.rpcDiscover) return { methods: announce.map((name) => ({ name })) };
    if (method === RPC.liveProviderList) return providers;
    if (method === RPC.integrationsConnections) return { items: [] };
    if (method === RPC.liveChannels) return { rooms, fetchedAt: Date.now(), source: t('automations.runs.testBadge') };
    if (failConnection && (method === RPC.liveConnect || method === RPC.livePick)) throw new Error('offline');
    if (method === RPC.liveConnect || method === RPC.livePick) return { connected: true, uniqueId: 'luna', roomId: '1', connectionId: 'c', native: true };
    return {};
  });
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:any(.*)*', component: { render: () => null } }] });
  const stores = createStoreHarness(Object.assign(client, { desktopOwner }));
  if (announce.length > 0) await stores.use(() => useCapabilityStore()).refresh(FIXTURE_ID.testHost);
  const wrapper = mountWithPlugins(ConnectionsPage, { attachTo: document.body, global: { plugins: [router, ...stores.plugins] } });
  const connection = useConnectionStore();
  connection.status = status;
  connection.recents = ['luna', 'mango'];
  if (status === 'connected') connection.activeCreator = 'luna';
  await flushPromises();
  calls.length = 0;
  return { wrapper, connection, calls, emitTopic, stores };
}

function buttonByText(wrapper: VueWrapper, text: string) {
  return defined(wrapper.findAll('button').find((button) => button.text() === text));
}

describe('ConnectionsPage', () => {
  it('connects to the typed creator', async () => {
    const { wrapper, connection, calls } = await mountPage();
    expect(buttonByText(wrapper, t('connection.connect')).attributes('disabled')).toBeDefined();
    await wrapper.get('#live-handle').setValue('luna');
    expect(connection.uniqueId).toBe('luna');
    await buttonByText(wrapper, t('connection.connect')).trigger('click');
    await flushPromises();
    expect(calls.find((call) => call.method === RPC.liveConnect)?.params).toMatchObject({ uniqueId: 'luna' });
  });

  it('keeps another provider’s rows through failed connection and Pick LIVE attempts until manual clear', async () => {
    const { wrapper, connection, calls, emitTopic, stores } = await mountPage('idle', [], [], true);
    const feed = stores.use(() => useLiveFeedStore());
    try {
      const platform = 'provider:org.remakelive.mock';
      emitTopic(TOPIC.liveUiEvent, { event: { kind: 'chat', author: 'bob', text: 'hello', platform } });
      await wrapper.get('#live-handle').setValue('luna');
      await buttonByText(wrapper, t('connection.connect')).trigger('click');
      await flushPromises();
      expect(connection.status).toBe('error');
      expect(feed.events.some(row => row.platform === platform)).toBe(true);
      connection.handlePickLive();
      await flushPromises();
      expect(calls.some(call => call.method === RPC.livePick)).toBe(true);
      expect(connection.status).toBe('error');
      connection.prepareMonitoredConnection('mango');
      emitTopic(TOPIC.liveConnected, { uniqueId: 'mango', roomId: '2' });
      expect(feed.events.some(row => row.platform === platform)).toBe(true);
      feed.resetEvents();
      expect(feed.events).toHaveLength(0);
    } finally {
      feed.dispose();
    }
  });

  it('connects to a creator selected from recents', async () => {
    const { wrapper, calls } = await mountPage();
    await wrapper.get('button[aria-label="Recent creators"]').trigger('click');
    await nextTick();
    const items = Array.from(document.querySelectorAll<HTMLElement>('[role="menuitem"]'));
    expect(items.map((item) => item.textContent?.trim())).toEqual(['@luna', '@mango']);
    defined(items[1]).click();
    await flushPromises();
    expect(calls.find((call) => call.method === RPC.liveConnect)?.params).toMatchObject({ uniqueId: 'mango' });
  });

  it('reveals the cookie field on demand', async () => {
    const { wrapper } = await mountPage();
    expect(wrapper.find('#live-cookie').exists()).toBe(false);
    await wrapper.get('input[type="checkbox"]').setValue(true);
    expect(wrapper.get('#live-cookie').attributes('type')).toBe('password');
  });

  it('uses an opted-in desktop session for both browsing and connecting to a selected room', async () => {
    const { wrapper, calls } = await mountPage();
    const fixture = 'sessionid=synthetic-room-search';
    await wrapper.get('input[type="checkbox"]').setValue(true);
    await wrapper.get('#live-cookie').setValue(` ${fixture} `);
    await buttonByText(wrapper, t('connections.explore.open')).trigger('click');
    await flushPromises();
    expect(calls.find(call => call.method === RPC.liveChannels)?.params).toMatchObject({ sessionCookie: fixture });
    await wrapper.get('.live-explorer tbody tr button').trigger('click');
    await flushPromises();
    expect(calls.find(call => call.method === RPC.liveConnect)?.params).toMatchObject({
      uniqueId: rooms[0]?.uniqueId,
      roomId: rooms[0]?.roomId,
      sessionCookie: fixture,
    });
    wrapper.unmount();
    expect(JSON.stringify(localStorage)).not.toContain(fixture);
  });

  it('clears the previous session and private rooms when the switch is turned off', async () => {
    const { wrapper, calls, connection } = await mountPage();
    const toggle = wrapper.get('input[type="checkbox"]');
    await toggle.setValue(true);
    await wrapper.get('#live-cookie').setValue('synthetic-rooms');
    await buttonByText(wrapper, t('connections.explore.open')).trigger('click');
    await flushPromises();
    expect(wrapper.find('.live-explorer tbody tr').exists()).toBe(true);
    await toggle.setValue(false);
    expect(connection.cookie).toBe('');
    expect(wrapper.find('.live-explorer tbody tr').exists()).toBe(false);
    calls.length = 0;
    await buttonByText(wrapper, t('connections.explore.open')).trigger('click');
    await flushPromises();
    expect(calls.find(call => call.method === RPC.liveChannels)?.params).not.toHaveProperty('sessionCookie');
    await wrapper.get('.live-explorer tbody tr button').trigger('click');
    await flushPromises();
    expect(calls.find(call => call.method === RPC.liveConnect)?.params).toMatchObject({ sessionCookie: '' });
  });

  it('keeps browser and demo sessions guest-only even if an old field was populated', async () => {
    const { wrapper, connection, calls } = await mountPage('idle', [], [], false, false);
    expect(wrapper.get('input[type="checkbox"]').attributes('disabled')).toBeDefined();
    expect(wrapper.find('#live-cookie').exists()).toBe(false);
    connection.useCookie = true;
    connection.cookie = 'synthetic-browser-value';
    await buttonByText(wrapper, t('connections.explore.open')).trigger('click');
    await flushPromises();
    await wrapper.get('.live-explorer tbody tr button').trigger('click');
    await flushPromises();
    expect(calls.find(call => call.method === RPC.liveChannels)?.params).not.toHaveProperty('sessionCookie');
    expect(calls.find(call => call.method === RPC.liveConnect)?.params).toMatchObject({ sessionCookie: '' });
    expect(JSON.stringify(calls)).not.toContain(connection.cookie);
  });

  it('locks the form and offers disconnect while live', async () => {
    const { wrapper, calls } = await mountPage('connected');
    expect(wrapper.get('#live-handle').attributes('disabled')).toBeDefined();
    // The creator lives in the (locked) field and the status in the panel header: no sentence repeats them.
    expect(wrapper.text()).not.toContain('Receiving events from');
    await buttonByText(wrapper, 'Disconnect').trigger('click');
    await flushPromises();
    expect(calls.some((call) => call.method === RPC.liveDisconnect)).toBe(true);
  });

  it.each<ConnectionStatus>(['connecting', 'retrying'])('cancels while %s and unlocks the form', async (status) => {
    const { wrapper, connection, calls } = await mountPage(status);
    expect(wrapper.get('#live-handle').attributes('disabled')).toBeDefined();
    const cancel = buttonByText(wrapper, t('common.cancel'));
    expect(cancel.attributes('disabled')).toBeUndefined();
    await cancel.trigger('click');
    await flushPromises();
    expect(calls.filter((call) => call.method === RPC.liveDisconnect)).toHaveLength(1);
    expect(connection.status).toBe('disconnected');
    expect(wrapper.get('#live-handle').attributes('disabled')).toBeUndefined();
    expect(buttonByText(wrapper, t('connection.connect'))).toBeDefined();
  });

  it('keeps the explorer visible but only browses after explicit request', async () => {
    const { wrapper, calls } = await mountPage();
    expect(calls).toHaveLength(0);
    expect(buttonByText(wrapper, t('connections.explore.open')).isVisible()).toBe(true);
    await buttonByText(wrapper, t('connections.explore.open')).trigger('click');
    await flushPromises();
    expect(calls[0]?.method).toBe(RPC.liveChannels);
    const rows = wrapper.findAll('.live-explorer tbody tr');
    expect(rows.map((row) => row.text())).toEqual([expect.stringContaining('@luna'), expect.stringContaining('@mango')]);
    expect(defined(rows[0]).text()).toContain('1,520');
    await defined(rows[1]).get('button').trigger('click');
    await flushPromises();
    expect(calls.find((call) => call.method === RPC.liveConnect)?.params).toMatchObject({ uniqueId: 'mango' });
  });

  it('keeps package errors visible when TikTok is still connected', async () => {
    const broken: ProviderEntry = {
      id: 'org.remakelive.tiktok',
      enabled: true,
      rollbackAvailable: false,
      error: 'Missing package',
    };
    const { wrapper } = await mountPage('connected', [RPC.liveProviderList], [broken]);
    expect(wrapper.get('.connections-page__live').text()).toContain(broken.error);
    expect(wrapper.find('#live-handle').exists()).toBe(true);
  });

  it('shows bundled TikTok and keeps its existing controls available', async () => {
    const tiktok: ProviderEntry = {
      id: 'org.remakelive.tiktok',
      source: 'bundled',
      enabled: true,
      manifest: { name: t('connections.live.title'), version: '1.0.0', protocol: 1, capabilities: [RPC.liveConnect, 'live.discovery'] },
      rollbackAvailable: false,
    };
    const { wrapper } = await mountPage('idle', [RPC.liveProviderList], [tiktok]);
    expect(wrapper.find('[data-guide="connection-options"]').exists()).toBe(false);
    expect(wrapper.text()).not.toContain(t('providers.source.bundled'));
    const add = wrapper.get('.connections-platforms__manage');
    await add.trigger('click');
    await flushPromises();
    expect(wrapper.get('dialog').attributes('open')).toBeDefined();
    expect(wrapper.get('dialog').find('input').exists()).toBe(false);
    expect(wrapper.find('.connections-platforms__nav').exists()).toBe(false);
    expect(wrapper.findAll('.connections-page__top .base-panel')).toHaveLength(2);
    expect(wrapper.text().split(t('connections.live.title'))).toHaveLength(2);
    expect(wrapper.find('#live-handle').exists()).toBe(true);
  });

  it('shows Twitch alone when it is the only bundled platform', async () => {
    const twitch: ProviderEntry = {
      id: 'org.remakelive.twitch',
      source: 'bundled',
      enabled: true,
      manifest: { name: 'Twitch', version: '0.1.0', protocol: 1, capabilities: ['live.ingest', EVENT_KIND.liveChat] },
      rollbackAvailable: false,
    };
    const { wrapper } = await mountPage('idle', [RPC.liveProviderList, RPC.liveProviderConnect], [twitch]);
    expect(wrapper.text()).toContain('Twitch');
    expect(wrapper.text()).not.toContain(t('connections.live.title'));
    expect(wrapper.find('#live-handle').exists()).toBe(false);
    expect(wrapper.find('.connections-platforms__nav').exists()).toBe(false);
    expect(wrapper.findAll('.connections-page__top .base-panel')).toHaveLength(2);
    expect(wrapper.get('.connections-page__explorer').text()).toContain(t('providers.discoveryFindChannel', { platform: 'Twitch' }));
  });

  it('shows the empty platform chooser when the host registry is empty', async () => {
    const { wrapper } = await mountPage('idle', [RPC.liveProviderList]);
    expect(wrapper.find('#live-handle').exists()).toBe(false);
    expect(wrapper.text()).toContain(t('providers.empty'));
  });

  it('points to plugins when no server connection exists', async () => {
    const { wrapper } = await mountPage();
    expect(wrapper.text()).toContain(t('connections.servers.emptyTitle'));
    expect(buttonByText(wrapper, t('connections.servers.openPlugins')).exists()).toBe(true);
  });

  it('keeps Cloud webhooks inside the bottom panel and out of the page otherwise', async () => {
    const { wrapper } = await mountPage();
    expect(wrapper.find('button[aria-label="Webhooks"]').exists()).toBe(false);
    expect(wrapper.find('.cloud-connections').exists()).toBe(false);

    const announced = await mountPage('idle', [RPC.integrationsConnections]);
    const panels = announced.wrapper.findAll('.base-panel').length;
    await announced.wrapper.get('button[aria-label="Webhooks"]').trigger('click');
    await flushPromises();
    const servers = announced.wrapper.get('.connections-page__servers');
    expect(servers.find('.cloud-connections').exists()).toBe(true);
    expect(servers.get('.base-panel__title').text()).toBe(t('connections.tabs.webhooks'));
    // The same panel switched area: no third panel was stacked.
    expect(announced.wrapper.findAll('.base-panel')).toHaveLength(panels);
    expect(announced.calls.some((call) => call.method === RPC.integrationsConnections)).toBe(true);
  });

  it('starts the monitor with the typed creator and follows the host when it stops', async () => {
    const { wrapper, calls, connection } = await mountPage();
    await wrapper.get('#live-handle').setValue('mango');
    const monitorSwitch = defined(wrapper.findAll<HTMLInputElement>('input[role="switch"]')[1]);
    await monitorSwitch.setValue(true);
    await buttonByText(wrapper, t('connection.connect')).trigger('click');
    await flushPromises();
    expect(calls.find((call) => call.method === 'live.monitor.start')?.params).toMatchObject({ uniqueId: 'mango' });
    expect(calls.some((call) => call.method === RPC.liveConnect)).toBe(false);
    expect(monitorSwitch.element.checked).toBe(true);

    const status = (enabled: boolean): LiveMonitorStatus => ({
      enabled, uniqueId: 'mango', phase: enabled ? 'waiting' : 'stopped',
      pollIntervalSeconds: 30, checks: 0, failures: 0,
      lastCheckedAt: null, nextCheckAt: null, lastError: null,
    });
    connection.monitorStatus = status(true);
    await nextTick();
    expect(monitorSwitch.element.checked).toBe(true);
    // The host can stop on its own (e.g. a manual disconnect elsewhere).
    connection.monitorStatus = status(false);
    await nextTick();
    expect(monitorSwitch.element.checked).toBe(false);
  });
});
