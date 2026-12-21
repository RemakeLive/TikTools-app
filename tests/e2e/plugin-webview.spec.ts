import {  } from '../../src/web/shared/testing/host-messages.ts';
import { translator } from '../../src/web/shared/i18n/test-message.ts';
import { expect, test } from '@playwright/test';

import { assertNoUnhandledCalls, baseHostState, emitTopic, installFakeHost, legacyMessagesOf, openApp, readHostState } from './fixtures/tiktools-host.ts';
import { PLUGIN_NODE_CLASSES } from '../../src/web/widgets/plugin-page/ui/plugin-node-classes.ts';
import { SONICBOOM_ID, SPEAK_ACTION, sonicboomWebviewUi } from './fixtures/plugins.ts';
import { installPluginUiOverride, routePluginFixture } from './fixtures/plugin-frame.ts';
import { ttsPageState, webviewPageState } from './fixtures/states.ts';
import { SEL, PLUGIN_TITLE } from './support/selectors.ts';
import { WAIT_MS } from './support/timeouts.ts';
import { TOPIC } from '../shared/index.ts';

const t = translator();

async function openTts(page: Parameters<typeof installFakeHost>[0]) {
  const tab = page.getByRole('link', { name: PLUGIN_TITLE.tts });
  await expect(tab).toBeVisible();
  await tab.click();
  await expect(page.getByRole('heading', { name: PLUGIN_TITLE.tts }).first()).toBeVisible();
}

test('legacy TTS section degrades to a status note without plugin UI', async ({ page }) => {
  // No `ui` descriptor: the legacy `tts` section kind renders the neutral
  // placeholder. Nothing plugin-specific (voices, tester, outputs) may
  // load in the main frontend.
  const consoleCapture = await installFakeHost(page, ttsPageState());
  await openApp(page);
  await openTts(page);

  await expect(page.locator(`.${PLUGIN_NODE_CLASSES.status}`)).toBeVisible();
  await expect(page.getByLabel('Default voice')).toHaveCount(0);
  await expect(page.getByLabel('Voice', { exact: true })).toHaveCount(0);
  await expect(page.getByLabel('Text', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Play' })).toHaveCount(0);
  await expect(page.locator('iframe.plugin-frame')).toHaveCount(0);

  await assertNoUnhandledCalls(page);
  consoleCapture.assertClean();
});

test('plugin UI renders inline and round-trips through the broker', async ({ page }) => {
  const consoleCapture = await installFakeHost(page, webviewPageState());
  await installPluginUiOverride(page);
  await routePluginFixture(page);
  await openApp(page);
  await openTts(page);

  const frame = page.frameLocator(SEL.pluginFrame);
  // Settings flow from the fake host into the frame through the real shim.
  await expect(frame.locator('#server')).toHaveText('http://127.0.0.1:17842', { timeout: WAIT_MS.frame });

  // Actions execute live through the scoped backend.
  await frame.locator('#speak').click();
  await expect(frame.locator('#log')).toContainText('ok', { timeout: WAIT_MS.short });
  const host = await readHostState(page);
  const executed = host.calls.filter((call) => call.method === 'plugins.action.execute');
  expect(executed.length).toBeGreaterThanOrEqual(1);
  expect(executed[0]?.params).toMatchObject({
    actionType: SPEAK_ACTION,
    live: true,
    pluginId: SONICBOOM_ID,
  });

  // Subscribed plugin events reach the frame; other plugins' do not.
  // Sentinel: a later legitimate event proves the frame already processed
  // (and rejected) the foreign one, so no fixed pause is needed.
  await emitTopic(page, TOPIC.pluginEvent, { pluginId: SONICBOOM_ID, eventType: 'speech.state' });
  await expect(frame.locator('#events')).toContainText('speech.state', { timeout: WAIT_MS.short });
  await emitTopic(page, TOPIC.pluginEvent, { pluginId: 'someone.else', eventType: 'intruder' });
  await emitTopic(page, TOPIC.pluginEvent, { pluginId: SONICBOOM_ID, eventType: 'sentinel.state' });
  await expect(frame.locator('#events')).toContainText('sentinel.state', { timeout: WAIT_MS.short });
  await expect(frame.locator('#events')).not.toContainText('intruder');

  await assertNoUnhandledCalls(page);
  consoleCapture.assertClean();
});

test('inline page pops out through desktop host messages', async ({ page }) => {
  const consoleCapture = await installFakeHost(page, webviewPageState());
  await installPluginUiOverride(page);
  await routePluginFixture(page);
  await openApp(page);
  await openTts(page);

  const frame = page.frameLocator(SEL.pluginFrame);
  await expect(frame.locator('#server')).toHaveText('http://127.0.0.1:17842', { timeout: WAIT_MS.frame });

  await page.getByRole('button', { name: t('plugins.page.openWindow') }).click();
  await expect
    .poll(async () => (await legacyMessagesOf(page, 'plugin-ui-open')).length)
    .toBe(1);
  expect((await legacyMessagesOf(page, 'plugin-ui-open'))[0]).toMatchObject({
    type: 'plugin-ui-open',
    pluginId: SONICBOOM_ID,
    pageId: 'tts',
  });

  // The same pop-out is keyboard-operable: focus + Enter sends a second one.
  const popOut = page.getByRole('button', { name: t('plugins.page.openWindow') });
  await popOut.focus();
  await expect(popOut).toBeFocused();
  await page.keyboard.press('Enter');
  await expect
    .poll(async () => (await legacyMessagesOf(page, 'plugin-ui-open')).length)
    .toBe(2);

  await assertNoUnhandledCalls(page);
  consoleCapture.assertClean();
});

test('renders the isolated view with a warning when an integrated request is unverified', async ({ page }) => {
  const state = baseHostState();
  state.automationSnapshot.pluginUis = [{
    ...sonicboomWebviewUi(), renderMode: 'integrated',
  }];
  await installFakeHost(page, state);
  await page.addInitScript(() => { window.__TIKTOOLS_PLUGIN_UI_BASE__ = '/__test-frame/'; });
  await page.route('**/__test-frame/**', route => route.fulfill({
    contentType: 'text/html', body: '<!doctype html><p>Isolated external view</p>',
  }));
  await openApp(page, '/feed');
  await page.getByRole('link', { name: PLUGIN_TITLE.tts }).click();
  await expect(page.frameLocator('iframe.plugin-frame').getByText('Isolated external view')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Check browser APIs' })).toHaveCount(0);
  const info = page.getByRole('region', { name: 'Plugin rendering' });
  await expect(info).toContainText('Isolated (iframe)');
  await expect(info.getByRole('status')).toContainText('not verified for integrated mode');
  await expect(info.getByRole('alert')).toHaveCount(0);
});


test('does not expose window controls for an integrated request without an iframe fallback', async ({ page }) => {
  const state = baseHostState();
  const { entry: _entry, ...descriptor } = sonicboomWebviewUi();
  state.automationSnapshot.pluginUis = [{ ...descriptor, renderMode: 'integrated' }];
  await installFakeHost(page, state);
  await openApp(page);
  await openTts(page);
  const info = page.getByRole('region', { name: 'Plugin rendering' });
  await expect(info).toContainText('Unavailable');
  await expect(page.getByText(t('plugins.page.windowHint'))).toHaveCount(0);
  await expect(page.locator(SEL.pluginFrame)).toHaveCount(0);
  await expect(page.getByRole('button', { name: t('plugins.page.openWindow') })).toHaveCount(0);
});

for (const entry of [undefined, 'ui/./index.html']) {
  test(`keeps the legacy page visible with a ${entry ? 'rejected' : 'missing'} preview entry`, async ({ page }) => {
    const { entry: _entry, ...descriptor } = sonicboomWebviewUi();
    const preview = entry ? { ...descriptor, entry } : descriptor;
    const state = ttsPageState();
    state.automationSnapshot.pluginUis = [{
      ...preview, renderMode: 'integrated',
    }];
    const capture = await installFakeHost(page, state);
    await openApp(page);
    await openTts(page);
    await expect(page.getByRole('region', { name: 'Plugin rendering' })).toContainText('Unavailable');
    await expect(page.locator(`.${PLUGIN_NODE_CLASSES.status}`)).toBeVisible();
    await expect(page.locator(SEL.pluginFrame)).toHaveCount(0);
    await expect(page.getByRole('button', { name: t('plugins.page.openWindow') })).toHaveCount(0);
    await assertNoUnhandledCalls(page);
    capture.assertClean();
  });
}
