import { translator } from '../../src/web/shared/i18n/test-message.ts';
import { expect, test } from '@playwright/test';

import { assertNoUnhandledCalls, emitTopic, installFakeHost, legacyMessagesOf, openApp, readHostState } from './fixtures/tiktools-host.ts';
import { PLUGIN_NODE_CLASSES } from '../../src/web/widgets/plugin-page/ui/plugin-node-classes.ts';
import { SONICBOOM_ID, SPEAK_ACTION } from './fixtures/plugins.ts';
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

test('SonicBoom can run host-rendered actions and return to its original plugin UI', async ({ page }) => {
  const state = webviewPageState();
  state.pluginOptions['plugin-action-options:sonicboom.server.speak:provider'] = {
    options: [{ value: 'supertonic', label: 'Supertonic' }],
  };
  state.pluginOptions['plugin-action-options:sonicboom.server.speak:voice'] = {
    options: [{ value: 'supertonic:M1', label: 'M1' }],
  };
  const capture = await installFakeHost(page, state);
  await installPluginUiOverride(page);
  await routePluginFixture(page);
  await openApp(page);
  await openTts(page);
  await expect(page.locator('iframe.plugin-frame')).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'Original plugin view' })).toHaveCount(0);
  const preview = new URL(page.url());
  preview.hash += '?sonicboomUi=host';
  await page.goto(preview.href);
  await expect(page.locator('iframe.plugin-frame')).toHaveCount(0);
  const inline = page.getByRole('region', { name: 'Inline SonicBoom controls' });
  await inline.getByLabel('Text', { exact: true }).fill('Offline speech fixture');
  await inline.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(inline.getByRole('status')).toHaveText('Speech queued');
  const host = await readHostState(page);
  expect(host.calls.find(call => call.method === 'plugins.action.execute')?.params).toMatchObject({
    pluginId: SONICBOOM_ID, actionType: SPEAK_ACTION, live: true,
    config: { text: 'Offline speech fixture', provider: 'supertonic', voice: 'supertonic:M1' },
  });
  await page.getByRole('button', { name: 'Original plugin view' }).click();
  await expect(page.locator('iframe.plugin-frame')).toHaveCount(1);
  await expect(inline).toHaveCount(0);
  await expect(page).not.toHaveURL(/sonicboomUi/);
  await assertNoUnhandledCalls(page);
  capture.assertClean();
});
