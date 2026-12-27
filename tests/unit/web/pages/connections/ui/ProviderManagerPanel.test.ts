import { afterEach, describe, expect, it, vi } from 'vitest';
import { enableAutoUnmount, flushPromises } from '@vue/test-utils';
import { defineComponent, h } from 'vue';
import { useCapabilityStore } from '@/entities/runtime/model/capabilities-store.ts';
import { translator } from '@/shared/i18n/test-message.ts';
import { createFakeControlClient, createStoreHarness } from '@/shared/lib/testing/fake-control-client.ts';
import { mountWithPlugins } from '@/shared/lib/testing/mount.ts';
import { useProviderManager, type ProviderEntry } from '@/entities/connection/model/provider-manager.ts';
import ProviderManagerPanel from '@/pages/connections/ui/ProviderManagerPanel.vue';
import { FIXTURE_ID, RPC, TOPIC, defined } from '@tests/shared/index.ts';

const t = translator();
const provider = 'org.remakelive.mock';
const manifest = { name: 'Offline LIVE Demo', version: '0.1.0', protocol: 1, capabilities: ['live.ingest'] };
const installed: ProviderEntry = { id: provider, source: 'installed', enabled: true, manifest, rollbackAvailable: false };
const session = {
  sessionId: 'mock-example',
  platform: `provider:${provider}`,
  stream: 'demo-stream',
  channel: { handle: 'demo-channel' },
  state: 'connected',
};

enableAutoUnmount(afterEach);
afterEach(() => vi.unstubAllGlobals());

async function mountPanel(
  entries: ProviderEntry[],
  initialSessions: unknown = [],
  failure?: 'sync' | 'list' | 'cleanup',
  installation?: Promise<ProviderEntry>,
  connectReply?: Promise<unknown>,
) {
  let mutated = false;
  const methods = [RPC.liveProviderList, RPC.liveProviderSessions, RPC.liveProviderConnect, RPC.liveProviderDisconnect];
  const supported: string[] = [...methods, RPC.liveProviderChannels];
  let sessions = initialSessions;
  const fake = createFakeControlClient((method, params) => {
    if (method === RPC.rpcDiscover) return { methods: supported.map((name) => ({ name })) };
    if (method === RPC.liveProviderList && mutated && failure === 'list') throw new Error('Inventory unavailable');
    if (method === RPC.liveProviderList) return [...entries];
    if (method === RPC.providerEnable) {
      mutated = true;
      entries[0] = { ...installed, enabled: false };
      if (failure === 'sync') throw new Error('Directory sync failed');
    }
    if (method === RPC.providerRemove && params?.providerId === provider) {
      const removed = entries.splice(0, 1);
      if (failure === 'cleanup' && removed.length) throw new Error('Cleanup incomplete');
      return null;
    }
    if (method === RPC.providerCatalog) return [{ id: 'org.example.new', name: 'New platform', publisher: 'Studio', release: 'abc' }];
    if (method === RPC.providerInstall) {
      if (installation) return installation;
      entries.push({ ...installed, id: 'org.example.new', manifest: { ...manifest, name: 'New platform' } });
      return entries.at(-1);
    }
    if (method === RPC.liveProviderChannels) return {
      source: params?.providerId,
      rooms: [{ uniqueId: session.channel.handle, nickname: 'Demo Room', title: 'Art', viewers: 12, roomId: '42' }],
    };
    if (method === RPC.liveProviderConnect) return connectReply ?? {};
    if (method === RPC.liveProviderSessions) return sessions;
    if (method === RPC.liveProviderDisconnect) sessions = [];
    return {};
  });
  const stores = createStoreHarness(fake.client);
  const capabilities = stores.use(() => useCapabilityStore());
  await capabilities.refresh(FIXTURE_ID.testHost);
  const host = defineComponent({
    setup() {
      const manager = useProviderManager();
      return () => h(ProviderManagerPanel, { manager });
    },
  });
  const wrapper = mountWithPlugins(host, { global: { plugins: stores.plugins } });
  return { wrapper, capabilities, ...fake };
}

describe('ProviderManagerPanel', () => {
  it.each(['connected', 'error', 'reconnecting'])(
    'handles %s before acknowledgement without opening the feed on retries',
    async (state) => {
      const reply = Promise.withResolvers<void>();
      const { wrapper, calls, emitTopic } = await mountPanel([installed], [], undefined, undefined, reply.promise);
      await flushPromises();
      await wrapper.get('form input[role="switch"]').setValue(true);
      await wrapper.get('input').setValue(session.channel.handle);
      await wrapper.get('form').trigger('submit');
      const stream = calls.find(call => call.method === RPC.liveProviderConnect)?.params?.stream;
      if (typeof stream !== 'string') throw new Error('Missing requested stream');
      const panel = wrapper.getComponent(ProviderManagerPanel);
      const update = (state: string) => emitTopic(TOPIC.livePlatformSession, {
        session: { ...session, stream, state },
      });
      update(state);
      update('connected');
      expect(panel.emitted('open-feed')).toBeUndefined();
      reply.resolve();
      await flushPromises();
      update('reconnecting');
      update('connected');
      await flushPromises();
      expect(panel.emitted('open-feed') ?? []).toHaveLength(state === 'connected' ? 1 : 0);
      await wrapper.get('form input[role="switch"]').setValue(false);
    },
  );

  it('cancels a pending redirect when disconnecting the requested stream from the list', async () => {
    const other = { ...session, sessionId: 'prior', channel: { handle: 'prior' } };
    const { wrapper, calls, emitTopic } = await mountPanel([installed], [other]);
    await flushPromises();
    await wrapper.get('form input[role="switch"]').setValue(true);
    await wrapper.get('input').setValue(session.channel.handle);
    await wrapper.get('form').trigger('submit');
    await flushPromises();
    const stream = calls.find(call => call.method === RPC.liveProviderConnect)?.params?.stream;
    if (typeof stream !== 'string') throw new Error('Missing requested stream');
    emitTopic(TOPIC.livePlatformSession, { session: { ...session, stream, state: 'connecting' } });
    await flushPromises();
    const rows = wrapper.findAll('.provider-manager__session');
    const row = defined(rows.find(item => item.text().includes(session.channel.handle)));
    await row.get('button').trigger('click');
    emitTopic(TOPIC.livePlatformSession, { session: { ...session, stream } });
    await flushPromises();
    expect(calls.find(call => call.method === RPC.liveProviderDisconnect)?.params?.stream).toBe(stream);
    expect(wrapper.getComponent(ProviderManagerPanel).emitted('open-feed')).toBeUndefined();
    await wrapper.get('form input[role="switch"]').setValue(false);
  });

  it('preserves the channel draft and live session when navigating between platforms', async () => {
    const other = { ...installed, id: 'org.example.second', manifest: { ...manifest, name: 'Other' } };
    const { wrapper, calls } = await mountPanel([installed, other], [session]);
    await flushPromises();
    await wrapper.get('input').setValue('draft');
    await wrapper.get('nav button[aria-pressed="false"]').trigger('click');
    expect(wrapper.text()).not.toContain(session.channel.handle);
    await wrapper.get('nav button[aria-pressed="false"]').trigger('click');
    expect(wrapper.get<HTMLInputElement>('input').element.value).toBe('draft');
    expect(wrapper.text()).toContain(session.channel.handle);
    expect(calls.some(call => call.method === RPC.liveProviderDisconnect)).toBe(false);
  });

  it('uses desktop management commands for trusted installation and availability', async () => {
    vi.stubGlobal('ipc', { postMessage: vi.fn() });
    const { wrapper, calls } = await mountPanel([installed], [session]);
    await flushPromises();
    await wrapper.get('.provider-manager__connect input').setValue('new-draft');
    expect(wrapper.find('nav input[role="switch"]').exists()).toBe(false);
    await wrapper.get('.connections-platforms__manage').trigger('click');
    await flushPromises();
    await wrapper.get('dialog input[role="switch"]').setValue(false);
    await flushPromises();
    expect(wrapper.get<HTMLInputElement>('.provider-manager__connect input').element.value).toBe(session.channel.handle);
    expect(calls.find(call => call.method === RPC.providerEnable)?.params).toEqual({ providerId: provider, enabled: false });
    expect(calls.some(call => call.method === RPC.liveProviderDisconnect)).toBe(false);
    expect(wrapper.find('dialog input[role="switch"]').exists()).toBe(true);
    expect(wrapper.get('dialog').text()).toContain('New platform');
    expect(wrapper.get('dialog').text()).toContain(t('providers.compatible', { publisher: 'Studio' }));
    await wrapper.get('dialog .provider-manager__catalog button').trigger('click');
    await flushPromises();
    expect(calls.find(call => call.method === RPC.providerInstall)?.params).toEqual({ providerId: 'org.example.new', release: 'abc' });
    expect(wrapper.get('nav button[aria-pressed="true"]').text()).toBe('New platform');
    expect(wrapper.get('dialog').attributes('open')).toBeUndefined();
  });

  it('removes an installed package only after confirmation', async () => {
    vi.stubGlobal('ipc', { postMessage: vi.fn() });
    const { wrapper, calls } = await mountPanel([installed]);
    await flushPromises();
    await wrapper.get('.connections-platforms__manage').trigger('click');
    await flushPromises();
    await wrapper.get('.provider-manager__installed button[aria-label]').trigger('click');
    expect(calls.some(call => call.method === RPC.providerRemove)).toBe(false);
    expect(wrapper.get('.base-confirm-dialog__message').text()).toBe(t('providers.removeMessage'));
    await wrapper.get('dialog .base-dialog__footer button.base-button--danger').trigger('click');
    await flushPromises();
    expect(calls.find(call => call.method === RPC.providerRemove)?.params).toEqual({ providerId: provider });
    expect(wrapper.find('nav button[aria-pressed]').exists()).toBe(false);
  });

  it('keeps a confirmed cleanup retry after the registry drops a package', async () => {
    vi.stubGlobal('ipc', { postMessage: vi.fn() });
    const { wrapper, calls } = await mountPanel([installed], [], 'cleanup');
    await flushPromises();
    await wrapper.get('.connections-platforms__manage').trigger('click');
    await flushPromises();
    await wrapper.get('.provider-manager__installed button[aria-label]').trigger('click');
    const confirm = 'dialog .base-dialog__footer button.base-button--danger';
    await wrapper.get(confirm).trigger('click');
    await flushPromises();
    expect(wrapper.text()).toContain('Cleanup incomplete');
    expect(wrapper.find('.provider-manager__installed').exists()).toBe(false);
    const retry = t('providers.removeNamed', { platform: provider });
    await defined(wrapper.findAll('button').find(button => button.text() === retry)).trigger('click');
    expect(calls.filter(call => call.method === RPC.providerRemove)).toHaveLength(1);
    await wrapper.get(confirm).trigger('click');
    await flushPromises();
    expect(calls.filter(call => call.method === RPC.providerRemove)).toHaveLength(2);
    expect(wrapper.text()).not.toContain('Cleanup incomplete');
  });

  for (const failure of ['sync', 'list'] as const) {
    it(`keeps the disabled state after a committed switch with a ${failure} failure`, async () => {
      vi.stubGlobal('ipc', { postMessage: vi.fn() });
      const { wrapper } = await mountPanel([installed], [], failure);
      await flushPromises();
      await wrapper.get('.connections-platforms__manage').trigger('click');
      await flushPromises();
      await wrapper.get('dialog input[role="switch"]').setValue(false);
      await flushPromises();
      expect(wrapper.get<HTMLInputElement>('input[role="switch"]').element.checked).toBe(false);
      expect(wrapper.find('.provider-manager__connect').exists()).toBe(false);
      expect(wrapper.text()).toContain(failure === 'sync' ? 'Directory sync failed' : 'Inventory unavailable');
    });
  }

  it('ignores a late install result after the host loses provider support', async () => {
    vi.stubGlobal('ipc', { postMessage: vi.fn() });
    const installation = Promise.withResolvers<ProviderEntry>();
    const { wrapper, capabilities } = await mountPanel([], [], undefined, installation.promise);
    await flushPromises();
    await wrapper.get('button[aria-haspopup="dialog"]').trigger('click');
    await flushPromises();
    await wrapper.get('dialog .provider-manager__catalog button').trigger('click');
    capabilities.invalidate();
    await flushPromises();
    installation.resolve({ ...installed, id: 'org.example.new' });
    await flushPromises();
    expect(wrapper.find('form').exists()).toBe(false);
    expect(wrapper.text()).not.toContain(manifest.name);
  });

  it('offers a missing package again while its existing session continues', async () => {
    vi.stubGlobal('ipc', { postMessage: vi.fn() });
    const { wrapper, calls } = await mountPanel([], [{ ...session, platform: 'provider:org.example.new' }]);
    await flushPromises();
    await wrapper.get('button[aria-haspopup="dialog"]').trigger('click');
    await flushPromises();
    await wrapper.get('dialog .provider-manager__catalog button').trigger('click');
    await flushPromises();
    expect(wrapper.get<HTMLInputElement>('.provider-manager__connect input').element.value).toBe(session.channel.handle);
    expect(wrapper.find('nav').exists()).toBe(false);
    expect(wrapper.get('.connections-page__live .base-panel__title').text()).toBe('New platform');
    expect(calls.some(call => call.method === RPC.liveProviderDisconnect)).toBe(false);
    await wrapper.get('button[aria-haspopup="dialog"]').trigger('click');
    await flushPromises();
    expect(wrapper.find('dialog .provider-manager__catalog').exists()).toBe(false);
  });

  it('keeps package metadata out of the channel form', async () => {
    const { wrapper, calls } = await mountPanel([installed]);
    await flushPromises();
    expect(wrapper.text()).toContain(manifest.name);
    expect(wrapper.text()).not.toContain(t('providers.source.installed'));
    await wrapper.get('input').setValue(' demo-channel ');
    await wrapper.get('form').trigger('submit');
    await flushPromises();
    expect(calls.find((call) => call.method === RPC.liveProviderConnect)?.params).toEqual({
      providerId: provider,
      channel: 'demo-channel',
      stream: expect.any(String),
    });
    expect(wrapper.text()).toContain(t('providers.requested'));
  });

  it('rejects a duplicate channel even when another channel is active', async () => {
    const other = { ...session, sessionId: 'another', stream: 'second', channel: { handle: 'another' } };
    const { wrapper, calls } = await mountPanel([installed], [session, other]);
    await flushPromises();
    await wrapper.get('input').setValue(' @DEMO-channel ');
    expect(wrapper.get('button[type="submit"]').attributes('disabled')).toBeDefined();
    await wrapper.get('form').trigger('submit');
    expect(calls.some(call => call.method === RPC.liveProviderConnect)).toBe(false);
    await wrapper.get('input').setValue('third');
    expect(wrapper.get('button[type="submit"]').attributes('disabled')).toBeUndefined();
  });

  it('loads an existing session and disconnects the selected stream', async () => {
    const { wrapper, calls } = await mountPanel([installed], [session]);
    await flushPromises();
    expect(wrapper.get<HTMLInputElement>('.provider-manager__connect input').element.value).toBe(session.channel.handle);
    const button = defined(wrapper.findAll('button').find((candidate) => candidate.text() === t('connection.disconnect')));
    await button.trigger('click');
    await flushPromises();
    expect(calls.find((call) => call.method === RPC.liveProviderDisconnect)?.params).toEqual({
      providerId: provider,
      stream: session.stream,
      expectedSessionId: session.sessionId,
    });
    expect(wrapper.text()).not.toContain(session.channel.handle);
  });

  it('uses live state changes to remove disconnected streams', async () => {
    const { wrapper, emitTopic } = await mountPanel([installed]);
    await flushPromises();
    emitTopic(TOPIC.livePlatformSession, { session });
    await flushPromises();
    expect(wrapper.get<HTMLInputElement>('.provider-manager__connect input').element.value).toBe(session.channel.handle);
    emitTopic(TOPIC.livePlatformSession, { session: { ...session, state: 'disconnected' } });
    await flushPromises();
    expect(wrapper.text()).not.toContain(session.channel.handle);
  });

  it('keeps an active error disconnectable and shows a terminal error without a disconnect action', async () => {
    const { wrapper, emitTopic } = await mountPanel([installed], [session]);
    await flushPromises();
    emitTopic(TOPIC.livePlatformSession, { session: { ...session, state: 'error', ended: false, error: { message: 'Reconnecting failed' } } });
    await flushPromises();
    expect(wrapper.text()).toContain('Reconnecting failed');
    expect(wrapper.findAll('button').some(button => button.text() === t('connection.disconnect'))).toBe(true);
    emitTopic(TOPIC.livePlatformSession, { session: { ...session, state: 'error', ended: true, error: { message: 'Provider stopped' } } });
    await flushPromises();
    expect(wrapper.text()).toContain('Provider stopped');
    expect(wrapper.findAll('button').some(button => button.text() === t('connection.disconnect'))).toBe(false);
  });

  it('replaces an old terminal failure with the retry status until the new session arrives', async () => {
    const ended = { ...session, state: 'error', ended: true, error: { message: 'Provider stopped' } };
    const { wrapper, emitTopic, calls } = await mountPanel([installed]);
    await flushPromises();
    emitTopic(TOPIC.livePlatformSession, { session: ended });
    await flushPromises();
    expect(wrapper.text()).toContain('Provider stopped');
    await wrapper.get('form').trigger('submit');
    await flushPromises();
    expect(wrapper.text()).not.toContain('Provider stopped');
    expect(wrapper.text()).toContain(t('providers.requested'));
    const replacement = { ...session, stream: 'new-stream', sessionId: 'replacement' };
    emitTopic(TOPIC.livePlatformSession, { session: replacement });
    await flushPromises();
    expect(wrapper.text()).not.toContain(t('providers.requested'));
    expect(wrapper.text()).toContain(t('providers.chatConnected'));
    expect(wrapper.text()).not.toContain('Provider stopped');
    expect(wrapper.find('.provider-manager__sessions').exists()).toBe(false);
    const disconnect = defined(wrapper.findAll('button').find(button => button.text() === t('connection.disconnect')));
    await disconnect.trigger('click');
    expect(calls.find(call => call.method === RPC.liveProviderDisconnect)?.params).toEqual({
      providerId: provider,
      stream: replacement.stream,
      expectedSessionId: replacement.sessionId,
    });
  });

  it('keeps a new session when a stale end races the initial snapshot', async () => {
    const baseline = Promise.withResolvers<unknown[]>();
    const { wrapper, emitTopic } = await mountPanel([installed], baseline.promise);
    emitTopic(TOPIC.livePlatformSession, { session: { ...session, sessionId: 'new' } });
    emitTopic(TOPIC.livePlatformSession, { session: { ...session, state: 'error', ended: true } });
    baseline.resolve([]);
    await flushPromises();
    expect(wrapper.get<HTMLInputElement>('.provider-manager__connect input').element.value).toBe(session.channel.handle);
    expect(wrapper.text()).toContain(t('providers.chatConnected'));
    expect(wrapper.findAll('button').some(button => button.text() === t('connection.disconnect'))).toBe(true);
  });

  it('applies an accepted replacement disconnect over an older in-flight snapshot', async () => {
    const baseline = Promise.withResolvers<unknown[]>();
    const { wrapper, emitTopic } = await mountPanel([installed], baseline.promise);
    const replacement = { ...session, sessionId: 'replacement' };
    emitTopic(TOPIC.livePlatformSession, { session: replacement });
    emitTopic(TOPIC.livePlatformSession, { session: { ...replacement, state: 'disconnected', ended: true } });
    baseline.resolve([session]);
    await flushPromises();
    expect(wrapper.text()).not.toContain(session.channel.handle);
    expect(wrapper.findAll('button').some(button => button.text() === t('connection.disconnect'))).toBe(false);
  });

  it('does not restore a disconnected stream from an in-flight snapshot', async () => {
    const baseline = Promise.withResolvers<unknown[]>();
    const { wrapper, emitTopic } = await mountPanel([installed], baseline.promise);
    emitTopic(TOPIC.livePlatformSession, { session: { ...session, state: 'disconnected' } });
    baseline.resolve([session]);
    await flushPromises();
    expect(wrapper.text()).not.toContain(session.channel.handle);
  });

  it('keeps provider controls disabled when the provider is disabled', async () => {
    const { wrapper } = await mountPanel([{ ...installed, enabled: false }]);
    await flushPromises();
    expect(wrapper.text()).toContain(t('providers.disabled'));
    expect(wrapper.find('input').exists()).toBe(false);
  });

  it('explains how to add a provider when the registry is empty', async () => {
    const { wrapper } = await mountPanel([]);
    await flushPromises();
    expect(wrapper.text()).toContain(t('providers.empty'));
    expect(wrapper.find('button[aria-haspopup="dialog"]').exists()).toBe(true);
  });
});


const directory = { ...manifest, capabilities: ['live.ingest', 'live.discovery'] };

it.each([{ authentication: undefined }, { authentication: ['session'] }])(
  'keeps manual chat when guest browsing is unavailable (%j)', async ({ authentication }) => {
    const { wrapper, calls } = await mountPanel([{ ...installed, manifest: { ...directory, authentication } }]);
    await flushPromises();
    expect(wrapper.text()).toContain(t('providers.discoveryGuide'));
    await wrapper.get('input').setValue(session.channel.handle);
    await wrapper.get('form').trigger('submit');
    expect(calls.some(call => call.method === RPC.liveProviderChannels)).toBe(false);
    expect(calls.some(call => call.method === RPC.liveProviderConnect)).toBe(true);
  },
);

it('browses only on request and selects the login without connecting or sending cookies', async () => {
  const entry = { ...installed, manifest: { ...directory, authentication: ['guest'] } };
  const { wrapper, calls } = await mountPanel([entry]);
  await flushPromises();
  const requests = () => calls.filter(call => call.method === RPC.liveProviderChannels);
  expect(requests()).toHaveLength(0);
  const button = (text: string) => defined(wrapper.findAll('button').find(item => item.text().includes(text)));
  await button(t('connections.explore.open')).trigger('click');
  await flushPromises();
  expect(requests().map(call => call.params)).toEqual([{ providerId: provider }]);
  await button('Demo Room').trigger('click');
  expect(calls.some(call => call.method === RPC.liveProviderConnect)).toBe(false);
  await wrapper.get('form').trigger('submit');
  expect(calls.find(call => call.method === RPC.liveProviderConnect)?.params).toMatchObject({
    providerId: provider,
    channel: session.channel.handle,
  });
});
