import { checkSinglePlatformLayout } from './support/connection-layout.ts';
import { HOST_MESSAGES } from '../../src/web/shared/testing/host-messages.ts';
import { testMessage } from '../../src/web/shared/i18n/test-message.ts';

const t = (key: string, params?: Record<string, string | number>): string => testMessage('en', key, params);
import manifest from '../fixtures/host/connection.json' with { type: 'json' };
import { expect, test } from '@playwright/test';

import { assertNoUnhandledCalls, emitTopic, installFakeHost, openApp, readHostState, releaseLiveProviderList } from './fixtures/tiktools-host.ts';
import {
  emptyState,
  sonicboomConnectedState,
  sonicboomDisconnectedState,
} from './fixtures/states.ts';
import { SEL } from './support/selectors.ts';
import { RPC, STORAGE_KEY, TOPIC } from '../shared/index.ts';

async function openConnections(page: Parameters<typeof installFakeHost>[0]) {
  const tab = page.getByRole('link', { name: t('navigation.connections') });
  await expect(tab).toBeVisible();
  await tab.click();
  await expect(tab).toHaveAttribute('aria-current', 'page');
}

test('connections page shows empty servers state without plugins', async ({ page }) => {
  const consoleCapture = await installFakeHost(page, emptyState());
  await openApp(page);
  await openConnections(page);

  await expect(page.getByText(t('connections.servers.emptyTitle'))).toBeVisible();

  await assertNoUnhandledCalls(page);
  consoleCapture.assertClean();
});

test('server connection success shows latency and stays editable', async ({ page }) => {
  const consoleCapture = await installFakeHost(page, sonicboomConnectedState());
  await openApp(page);
  await openConnections(page);

  const server = page.getByRole('button', { name: /SonicBoom Server/ });
  await expect(server).toBeVisible();
  await server.click();

  // The detail opens inside the server panel: the header carries the probe
  // status while the body keeps the connection fields editable.
  await expect(page.getByText(t('connections.servers.connectedIn', { ms: 12 }))).toBeVisible();
  const urlField = page.locator(SEL.pluginServerInput).first();
  await expect(urlField).toBeEnabled();
  await expect(urlField).toHaveValue('http://127.0.0.1:17842');

  await assertNoUnhandledCalls(page);
  consoleCapture.assertClean();
});

test('server connection failure shows the error without an app-wide crash', async ({
  page,
}) => {
  const consoleCapture = await installFakeHost(page, sonicboomDisconnectedState());
  await openApp(page);
  await openConnections(page);

  const server = page.getByRole('button', { name: /SonicBoom Server/ });
  await expect(server).toBeVisible();
  await server.click();

  // Explicit probe; the inline form stays visible and the panel header
  // reports the failure while the body keeps the host error.
  // SonicBoom cards label the probe as a connect action.
  await page.getByRole('button', { name: /Connect SonicBoom/ }).click();
  await expect(page.getByText(t('connections.servers.failed'))).toBeVisible();
  await expect(page.getByText('connection refused', { exact: false }).first()).toBeVisible();

  // Settings remain editable after a failed probe.
  const urlField = page.locator(SEL.pluginServerInput).first();
  await expect(urlField).toBeEnabled();
  await expect(page.getByRole('link', { name: t('navigation.connections') })).toHaveAttribute(
    'aria-current',
    'page',
  );

  await assertNoUnhandledCalls(page);
  consoleCapture.assertClean();
});

test('a server imports a token through the shared card without showing the secret', async ({ page }) => {
  const { baseHostState } = await import('./fixtures/tiktools-host.ts');
  const { sonicboomStatus, sonicboomDescriptor } = await import('./fixtures/plugins.ts');
  const id = manifest.id;
  const state = baseHostState();
  state.automationSnapshot.plugins = [sonicboomStatus({
    descriptor: sonicboomDescriptor({ id, name: { default: manifest.name },
      supportsTokenProvisioning: false, supportsTokenImport: true, actionTypeIds: [] }),
  })];
  state.automationSnapshot.pluginPages = [{ id: 'connection', pluginId: id,
    title: { default: 'Connection' }, sections: [{ kind: 'connection' }],
    source: { kind: 'plugin', pluginId: id } }];
  state.pluginSettings[id] = { schema: manifest.settings.schema, values: { serverUrl: 'http://127.0.0.1:17453' } };
  state.pluginHealth[id] = { ok: false, latencyMs: 1, error: HOST_MESSAGES.apiTokenMissing };
  const capture = await installFakeHost(page, state);
  await openApp(page);
  await openConnections(page);
  await page.getByRole('button', { name: /Test connection/ }).click();
  const importButton = page.getByRole('button', { name: t('plugins.connection.actions.import'), exact: true });
  await expect(importButton).toBeVisible();
  await expect(page.getByRole('button', { name: t('plugins.connection.getToken') })).toHaveCount(0);
  await importButton.click();
  await expect(page.getByText(t('plugins.messages.tokenImported'))).toBeVisible();
  await expect(page.getByText(t('plugins.messages.tokenImported'))).toHaveClass(/credentials__details--ok/);
  await expect(page.getByText(t('connections.servers.connectedIn', { ms: 1 }))).toBeVisible();
  await expect(page.locator(SEL.pluginServerPassword)).toHaveValue('••••••••');
  await assertNoUnhandledCalls(page);
  capture.assertClean();
});

async function automaticServerState() {
  const { baseHostState } = await import('./fixtures/tiktools-host.ts');
  const { sonicboomStatus, sonicboomDescriptor } = await import('./fixtures/plugins.ts');
  const state = baseHostState();
  state.automationSnapshot.plugins = [sonicboomStatus({ descriptor: sonicboomDescriptor({
    id: manifest.id, name: { default: manifest.name }, supportsTokenProvisioning: false,
    supportsTokenImport: true, supportsTokenDiscovery: true, actionTypeIds: [],
  }) })];
  state.automationSnapshot.pluginPages = [{ id: 'connection', pluginId: manifest.id,
    title: { default: 'Connection' }, sections: [{ kind: 'connection' }], source: { kind: 'plugin', pluginId: manifest.id } }];
  state.pluginSettings[manifest.id] = { schema: manifest.settings.schema, values: { serverUrl: 'http://127.0.0.1:17453' } };
  state.pluginHealth[manifest.id] = { ok: false, latencyMs: 1, error: HOST_MESSAGES.apiTokenMissing };
  return state;
}

test('automatic setup chooses a profile and distinguishes API availability from gameplay readiness', async ({ page }) => {
  const state = await automaticServerState();
  state.pluginTokenCandidates = { [manifest.id]: [
    { id: 'aabbccddeeff0011', label: 'Steam — Local installation' },
    { id: '1122334455667788', label: 'Mod profile: Stream' },
  ] };
  state.pluginSetupEndpoints = { [manifest.id]: 'http://127.0.0.1:18053' };
  state.pluginSetupHealth = {
    [manifest.id]: { ok: false, reachable: true, gameplayReady: false, latencyMs: 1, error: HOST_MESSAGES.apiReachableGameplayUnavailable },
  };
  const capture = await installFakeHost(page, state);
  await openApp(page);
  await openConnections(page);
  await page.getByRole('button', { name: /Test connection/ }).click();
  await page.getByRole('button', { name: t('plugins.connection.actions.auto'), exact: true }).click();
  await expect(page.getByText('Steam — Local installation')).toBeVisible();
  await expect(page.getByText('Mod profile: Stream')).toBeVisible();
  await expect(page.getByText(t('plugins.messages.tokenImported'))).toHaveCount(0);
  await page.locator('.credentials__candidate-list li')
    .filter({ hasText: 'Mod profile: Stream' })
    .getByRole('button', { name: t('plugins.connection.useConfiguration') })
    .click();
  await expect(page.getByText(t('plugins.messages.tokenImported'))).toBeVisible();
  await expect(page.getByText(t('plugins.messages.tokenImported'))).toHaveClass(/credentials__details--ok/);
  await expect(page.getByText(t('connections.servers.apiNotReady'), { exact: true }).first()).toBeVisible();
  await expect(page.locator(SEL.pluginServerPassword)).toHaveValue('••••••••');
  await expect(page.locator('.connection-editor input').first()).toHaveValue('http://127.0.0.1:18053');
  await assertNoUnhandledCalls(page);
  capture.assertClean();
});

test('server setup offers a folder picker when automatic discovery finds nothing', async ({ page }) => {
  const state = await automaticServerState();
  const capture = await installFakeHost(page, state);
  await openApp(page);
  await openConnections(page);
  await page.getByRole('button', { name: /Test connection/ }).click();
  await page.getByRole('button', { name: t('plugins.connection.actions.auto'), exact: true }).click();
  await expect(page.getByRole('button', { name: t('plugins.connection.actions.folder'), exact: true })).toBeVisible();
  await page.getByRole('button', { name: t('plugins.connection.actions.folder'), exact: true }).click();
  await expect(page.getByText(t('plugins.messages.tokenImported'))).toBeVisible();
  await expect(page.getByText(t('plugins.messages.tokenImported'))).toHaveClass(/credentials__details--ok/);
  await expect(page.getByText(t('connections.servers.connectedIn', { ms: 1 }))).toBeVisible();
  await assertNoUnhandledCalls(page);
  capture.assertClean();
});


test('adds, disables and removes a provider from one platform dialog', async ({ page }) => {
  const state = emptyState();
  state.announcedMethods = [RPC.liveProviderList, RPC.liveProviderConnect];
  state.livePlatforms = [{
    id: 'org.remakelive.tiktok',
    enabled: true,
    manifest: { name: t('connections.live.title'), capabilities: [RPC.liveConnect, 'live.discovery'] },
  }];
  state.platformCatalog = [{ id: 'org.example.demo', name: 'Demo LIVE', publisher: 'Demo', release: 'fixture' }];
  const capture = await installFakeHost(page, state, { locale: 'en' });
  await openApp(page);
  await openConnections(page);

  const nav = page.getByRole('navigation', { name: t('providers.title') });
  const manage = page.getByRole('button', { name: t('providers.add') });
  const dialog = page.getByRole('dialog', { name: t('providers.add') });
  const panel = page.locator('.connections-page__live');
  const discovery = page.locator('.connections-page__explorer');
  await checkSinglePlatformLayout(page);
  await expect(page.locator('main').getByText(t('connections.live.title'), { exact: true })).toHaveCount(1);
  await expect(discovery.getByRole('button', { name: t('connections.explore.open'), exact: true })).toBeVisible();

  await manage.click();
  await expect(dialog.getByRole('switch', { name: t('providers.enableNamed', { platform: t('connections.live.title') }) })).toBeChecked();
  await dialog.getByRole('button', { name: t('common.add'), exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(nav.getByRole('button', { name: 'Demo LIVE' })).toHaveAttribute('aria-pressed', 'true');
  await expect(discovery.getByText(t('providers.discoveryGuide'))).toBeVisible();
  await expect(page.locator('.connections-page__top > .base-panel')).toHaveCount(3);

  await manage.click();
  const enabled = dialog.getByRole('switch', { name: t('providers.enableNamed', { platform: 'Demo LIVE' }) });
  const tiktok = dialog.getByRole('switch', { name: t('providers.enableNamed', { platform: t('connections.live.title') }) });
  expect((await enabled.boundingBox())?.x).toBe((await tiktok.boundingBox())?.x);
  await enabled.click();
  await expect(enabled).not.toBeChecked();
  await expect(panel.getByText(t('providers.disabled'))).toBeVisible();

  const removeLabel = t('providers.removeNamed', { platform: 'Demo LIVE' });
  const remove = dialog.getByRole('button', { name: removeLabel });
  await expect(remove.locator('svg')).toBeVisible();
  const defaultColor = await remove.evaluate(element => getComputedStyle(element).color);
  await remove.hover();
  await expect(remove).not.toHaveCSS('color', defaultColor);
  await remove.click();
  await page.getByRole('dialog', { name: removeLabel }).getByRole('button', { name: t('common.remove') }).click();
  await expect(nav.getByRole('button', { name: 'Demo LIVE' })).toHaveCount(0);
  await assertNoUnhandledCalls(page);
  capture.assertClean();
});

for (const provider of [{ id: 'org.remakelive.kick', name: 'Kick' }, { id: 'org.remakelive.twitch', name: 'Twitch' }]) {
  test(`opens only ${provider.name} chat from its connection and returns to the combined feed`, async ({ page }) => {
    const platform = `provider:${provider.id}`;
    const state = emptyState();
    state.announcedMethods = [RPC.liveProviderList, RPC.liveProviderSessions];
    state.livePlatforms = [{ id: provider.id, enabled: true, manifest: { name: provider.name, capabilities: ['live.ingest'] } }];
    state.liveProviderSessions = [{
      sessionId: 'session-1',
      platform,
      stream: 'stream-1',
      state: 'connected',
      channel: { handle: 'live-channel', roomId: 'first-room' },
    }];
    state.leaderboard = [{ uniqueId: 'outside', nickname: 'Outside viewer', points: 120, level: 2 }];
    const capture = await installFakeHost(page, state, { locale: 'en' });

    await openApp(page);
    await openConnections(page);
    const panel = page.locator('.connections-page__live');
    await expect(panel.getByRole('textbox', { name: t('providers.channel') })).toHaveValue('live-channel');
    await expect(panel.locator('.base-panel__header')).toContainText(t('providers.chatConnected'));
    const footer = page.locator('.app-status-bar');
    await footer.getByRole('button', { name: new RegExp(`${provider.name} · live-channel`) }).click();
    const feed = page.getByRole('log', { name: `${t('feed.title')} · ${provider.name}` });
    await expect(feed).toBeVisible();

    await emitTopic(page, TOPIC.liveUiEvent, {
      event: { kind: 'chat', author: 'viewer', text: 'From the selected provider', platform, roomId: 'first-room' },
    });
    await emitTopic(page, TOPIC.liveUiEvent, {
      event: { kind: 'chat', author: 'viewer', text: 'From another source' },
    });
    await expect(feed.getByText('From the selected provider')).toBeVisible();
    await expect(feed.getByText('From another source')).toHaveCount(0);
    await expect(page.getByText('Outside viewer')).toHaveCount(0);

    await test.step('switch between channels from the same provider', async () => {
      await emitTopic(page, TOPIC.livePlatformSession, {
        session: {
          sessionId: 'session-2',
          platform,
          stream: 'stream-2',
          state: 'connected',
          channel: { handle: 'second-channel', roomId: 'second-room' },
        },
      });
      await emitTopic(page, TOPIC.liveUiEvent, {
        event: { kind: 'chat', author: 'viewer', text: 'Second channel', platform, roomId: 'second-room' },
      });
      await expect(feed.getByText('Second channel')).toHaveCount(0);
      await footer.getByRole('button', { name: new RegExp(`^${provider.name} ·`) }).click();
      await page.getByRole('menuitem', { name: /second-channel/ }).click();
      await expect(feed.getByText('Second channel')).toBeVisible();
      await expect(feed.getByText('From the selected provider')).toHaveCount(0);
    });

    await page.setViewportSize({ width: 320, height: 755 });
    const header = page.locator('.feed-header .base-panel__header');
    await expect.poll(() => header.evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0);
    await page.getByRole('button', { name: t('providers.allFeeds') }).click();
    await page.setViewportSize({ width: 1280, height: 755 });
    await expect(page.getByRole('log').getByText('From another source')).toBeVisible();
    await expect(page.getByText('Outside viewer')).toBeVisible();
    await assertNoUnhandledCalls(page);
    capture.assertClean();
  });
}

test('the footer follows one, two and three live sessions across screens', async ({ page }) => {
  const state = emptyState();
  state.announcedMethods = [RPC.liveProviderList, RPC.liveProviderSessions];
  state.livePlatforms = [
    { id: 'org.remakelive.tiktok', enabled: true, manifest: { name: 'TikTok LIVE', capabilities: [RPC.liveConnect] } },
    { id: 'org.remakelive.kick', enabled: true, manifest: { name: 'Kick', capabilities: ['live.ingest'] } },
    { id: 'org.remakelive.twitch', enabled: true, manifest: { name: 'Twitch', capabilities: ['live.ingest'] } },
  ];
  const kick = {
    sessionId: 'kick-session',
    stream: 'kick-stream',
    platform: 'provider:org.remakelive.kick',
    channel: { handle: 'kick-channel' },
    state: 'connected',
  } as const;
  const twitch = {
    sessionId: 'twitch-session',
    stream: 'twitch-stream',
    platform: 'provider:org.remakelive.twitch',
    channel: { handle: 'twitch-channel' },
    state: 'connected',
  } as const;
  state.liveProviderSessions = [kick];
  const capture = await installFakeHost(page, state, { locale: 'en' });
  await openApp(page);
  await openConnections(page);

  const footer = page.locator('.app-status-bar');
  const kickButton = footer.getByRole('button', { name: /^Kick ·/ });
  const twitchButton = footer.getByRole('button', { name: /^Twitch ·/ });
  const tiktokButton = footer.getByRole('button', { name: /^TikTok LIVE ·/ });

  await test.step('use gray for disconnected platforms and open the Twitch feed once connected', async () => {
    await expect(kickButton).toHaveAttribute('data-connection-state', 'connected');
    await expect(kickButton).toContainText('kick-channel');
    await expect(kickButton).not.toContainText(t('providers.chatConnected'));
    await expect(twitchButton).toHaveAttribute('data-connection-state', 'disconnected');
    const offlineColor = await twitchButton.locator('[data-platform-mark]').evaluate(mark => getComputedStyle(mark).backgroundColor);
    await emitTopic(page, TOPIC.livePlatformSession, { session: { ...twitch, state: 'reconnecting' } });
    await expect(twitchButton.locator('.motion-pulse')).toHaveCount(1);
    await emitTopic(page, TOPIC.livePlatformSession, { session: twitch });
    await expect(twitchButton.locator('[data-platform-mark]')).not.toHaveCSS('background-color', offlineColor);
    await twitchButton.click();
    await expect(page.getByRole('log', { name: `${t('feed.title')} · Twitch` })).toBeVisible();
  });

  await test.step('keep the same platform buttons as more sessions join and disconnect', async () => {
    await emitTopic(page, TOPIC.liveConnected, { uniqueId: 'tiktok-channel' });
    await expect(tiktokButton).toHaveAttribute('data-connection-state', 'connected');
    await expect(footer.locator('[data-connection-state="connected"]')).toHaveCount(3);
    await tiktokButton.click();
    const nativeFeed = page.getByRole('log', { name: `${t('feed.title')} · TikTok LIVE` });
    await expect(nativeFeed).toBeVisible();
    await emitTopic(page, TOPIC.liveUiEvent, {
      event: { kind: 'chat', author: 'viewer', text: 'From Kick', platform: kick.platform },
    });
    await emitTopic(page, TOPIC.liveUiEvent, {
      event: { kind: 'chat', author: 'viewer', text: 'From TikTok' },
    });
    await expect(nativeFeed.getByText('From TikTok')).toBeVisible();
    await expect(nativeFeed.getByText('From Kick')).toHaveCount(0);
    await page.setViewportSize({ width: 320, height: 755 });
    const header = page.locator('.feed-header .base-panel__header');
    await expect.poll(() => header.evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0);
    await page.getByRole('button', { name: t('providers.allFeeds') }).click();
    await page.setViewportSize({ width: 1280, height: 755 });
    await expect(page.getByRole('log').getByText('From Kick')).toBeVisible();
    await emitTopic(page, TOPIC.liveDisconnected);
    await expect(footer.locator('[data-connection-state="connected"]')).toHaveCount(2);
    await emitTopic(page, TOPIC.livePlatformSession, { session: { ...twitch, state: 'disconnected', ended: true } });
    await expect(twitchButton).toHaveAttribute('data-connection-state', 'disconnected');
    await expect(twitchButton).toContainText('Twitch');
    await twitchButton.click();
    await expect(page.getByRole('navigation', { name: t('providers.title') }).getByRole('button', { name: 'Twitch' }))
      .toHaveAttribute('aria-pressed', 'true');
  });
  await assertNoUnhandledCalls(page);
  capture.assertClean();
});

for (const providerEnabled of [false, true]) {
  test(`legacy Twitch plugin navigation with native provider enabled=${providerEnabled}`, async ({ page }) => {
    const providerId = 'org.remakelive.twitch';
    const pluginId = 'tiktools.twitch';
    const state = emptyState();
    state.announcedMethods = [RPC.liveProviderList, RPC.liveProviderSessions, RPC.liveProviderConnect];
    state.livePlatforms = [{ id: providerId, enabled: providerEnabled, manifest: { name: 'Twitch', capabilities: ['live.ingest'] } }];
    state.automationSnapshot.pluginPages = [{
      pluginId, id: 'main', title: { default: 'Legacy Twitch', i18key: '' },
      source: { kind: 'plugin', pluginId },
      sections: [{ kind: 'text', text: { default: 'Legacy Twitch reference', i18key: '' } }],
    }];
    await installFakeHost(page, state, { locale: 'en' });
    await openApp(page, `/#/plugins/${pluginId}/main`);
    const legacyLink = page.getByRole('link', { name: 'Legacy Twitch' });
    if (providerEnabled) {
      await expect(page).toHaveURL(new RegExp(`/connections\\?provider=${providerId.replaceAll('.', '\\.')}\$`));
      await expect(legacyLink).toHaveCount(0);
    } else {
      await expect(legacyLink).toBeVisible();
      await expect(page).toHaveURL(/\/plugins\/tiktools\.twitch\/main$/);
    }
    await assertNoUnhandledCalls(page);
  });
}


test('legacy Twitch bookmark waits for the native provider without an installed plugin page', async ({ page }) => {
  const providerId = 'org.remakelive.twitch';
  const pluginId = 'example.other-plugin';
  const state = emptyState();
  state.announcedMethods = [RPC.liveProviderList, RPC.liveProviderSessions, RPC.liveProviderConnect];
  state.livePlatforms = [{ id: providerId, enabled: true, manifest: { name: 'Twitch', capabilities: ['live.ingest'] } }];
  state.holdLiveProviderList = true;
  state.automationSnapshot.pluginPages = [{
    pluginId, id: 'main', title: { default: 'Other plugin', i18key: '' },
    source: { kind: 'plugin', pluginId },
    sections: [{ kind: 'text', text: { default: 'Other plugin page', i18key: '' } }],
  }];

  const capture = await installFakeHost(page, state, { locale: 'en' });
  await openApp(page, '/#/plugins/tiktools.twitch/main');
  // The sidebar shows that automation has loaded before provider inventory.
  await expect(page.getByRole('link', { name: 'Other plugin' })).toBeVisible();
  // A fallback already changes the saved tab even if its lazy route has not rendered.
  const savedTab = await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}').tab, STORAGE_KEY.viewState);
  expect(savedTab).toBe('plugin:tiktools.twitch:main');
  await expect(page).toHaveURL(/\/plugins\/tiktools\.twitch\/main$/);

  await releaseLiveProviderList(page);
  await expect(page).toHaveURL(/\/connections\?provider=org\.remakelive\.twitch$/);
  await expect(page.locator('.connections-page__live .base-panel__title')).toHaveText('Twitch');
  await expect(page.getByRole('navigation', { name: t('providers.title') })).toHaveCount(0);
  await assertNoUnhandledCalls(page);
  capture.assertClean();
});

test('provider feed opt-in waits for the requested stream and never redirects on retries', async ({ page }) => {
  const state = emptyState();
  const provider = 'org.remakelive.kick';
  state.announcedMethods = [RPC.liveProviderList, RPC.liveProviderSessions, RPC.liveProviderConnect];
  state.livePlatforms = [
    { id: provider, enabled: true, manifest: { name: 'Kick', capabilities: ['live.ingest'] } },
    { id: 'org.remakelive.twitch', enabled: true, manifest: { name: 'Twitch', capabilities: ['live.ingest'] } },
  ];
  const capture = await installFakeHost(page, state, { locale: 'en' });
  await openApp(page);
  await openConnections(page);
  const panel = page.locator('.connections-page__live');
  const preference = panel.getByRole('switch', { name: t('connections.live.openFeedAfterConnect') });
  const nav = page.getByRole('navigation', { name: t('providers.title') });

  await test.step('keep the choice independent for each provider', async () => {
    await expect(preference).not.toBeChecked();
    await preference.click();
    await nav.getByRole('button', { name: 'Twitch' }).click();
    await expect(preference).not.toBeChecked();
    await nav.getByRole('button', { name: 'Kick' }).click();
    await expect(preference).toBeChecked();
  });

  await panel.getByRole('textbox').fill('live-channel');
  await panel.getByRole('button', { name: t('connection.connect'), exact: true }).click();
  await expect(panel.getByText(t('providers.requested'))).toBeVisible();
  const { calls } = await readHostState(page);
  const stream = calls.find(call => call.method === RPC.liveProviderConnect)?.params.stream;
  if (typeof stream !== 'string') throw new Error('Expected the requested stream identifier');
  const session = {
    sessionId: 'chosen', platform: 'provider:' + provider, stream, state: 'connected',
    channel: { handle: 'live-channel', roomId: 'chosen-room' },
  };

  await test.step('ignore other streams and wait for a confirmed connection', async () => {
    await emitTopic(page, TOPIC.livePlatformSession, { session: { ...session, sessionId: 'other', stream: 'other' } });
    await emitTopic(page, TOPIC.livePlatformSession, { session: { ...session, state: 'connecting' } });
    await expect(panel).toBeVisible();
    await emitTopic(page, TOPIC.livePlatformSession, { session });
    await expect(page.getByRole('log', { name: t('feed.title') + ' · Kick' })).toBeVisible();
    await expect(page).toHaveURL(/room=chosen-room/);
  });

  await openConnections(page);
  await emitTopic(page, TOPIC.livePlatformSession, { session: { ...session, state: 'reconnecting' } });
  await emitTopic(page, TOPIC.livePlatformSession, { session });
  await expect(panel).toBeVisible();
  await assertNoUnhandledCalls(page);
  capture.assertClean();
});
