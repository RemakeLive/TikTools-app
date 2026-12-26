import { testMessage, translator } from '../../src/web/shared/i18n/test-message.ts';
import { expect, test } from '@playwright/test';

import { assertNoUnhandledCalls, installFakeHost, openApp } from './fixtures/tiktools-host.ts';
import { installPluginUiOverride, routePluginFixture } from './fixtures/plugin-frame.ts';
import {
  connectedCreatorState,
  connectionPageState,
  emptyState,
  formPageState,
  listPageState,
  sonicboomConnectedState,
  sonicboomDisconnectedState,
  ttsPageState,
  webviewPageState,
} from './fixtures/states.ts';
import { SEL, PLUGIN_TITLE } from './support/selectors.ts';
import { WAIT_MS } from './support/timeouts.ts';

const t = translator();
const te = (key: string): string => testMessage('es', key);

// The snapshots are captured against the CI diagnostics build (#420).
test.skip(process.env.TIKTOOLS_E2E_BUILT_APP !== '1', 'Visual baselines use the built app.');

/**
 * Deterministic screenshot coverage. Every visual test first asserts
 * semantic state, then captures. The clock is frozen and all fixture data
 * is fixed, so baselines stay stable across runs.
 */

async function freezeClock(page: Parameters<typeof installFakeHost>[0]) {
  await page.clock.install({ time: new Date('2026-01-15T12:00:00Z') });
}

// The feed now adapts to user-selected spacing, position and width. Assert
// the geometry of both fixtures directly, including keyboard navigation.
async function checkFeedLayout(page: Parameters<typeof installFakeHost>[0]) {
  const inspector = page.locator('.feed-inspector');
  const tabs = inspector.getByRole('tab');
  await expect(tabs).toHaveText([t('settingsLayout.workspace.audience'), t('settingsLayout.workspace.selection')]);
  await expect(tabs.first()).toHaveAttribute('aria-selected', 'true');
  await expect(tabs.last()).toBeDisabled();
  await expect(inspector).toHaveCSS('width', '340px');
  const close = inspector.getByRole('button', { name: t('feed.inspector.hide') });
  const gear = page.getByRole('button', { name: t('settingsLayout.workspace.feed') });
  const [first, second, end, display, stream, aside] = await Promise.all(
    [tabs.first(), tabs.last(), close, gear, page.locator(SEL.feedStream), inspector].map(item => item.boundingBox()),
  );
  if (!first || !second || !end || !display || !stream || !aside) throw Error('Incomplete feed layout');
  expect(first.width).toBeCloseTo(second.width, 0);
  expect(first.y).toBe(second.y);
  expect(first.x + first.width).toBeLessThanOrEqual(second.x);
  expect(second.x + second.width).toBeLessThanOrEqual(end.x);
  expect(Math.abs(first.y + first.height / 2 - end.y - end.height / 2)).toBeLessThan(2);
  expect(stream.x + stream.width).toBeLessThan(aside.x);
  expect(display.y + display.height).toBeLessThanOrEqual(stream.y);
  expect(aside.x + aside.width).toBeLessThanOrEqual(await page.evaluate(() => innerWidth));
  await gear.press('Enter');
  await expect(page.locator('#display-inline')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(gear).toBeFocused();
  await expect(inspector).toBeVisible();
}

test('main feed empty state', async ({ page }) => {
  const consoleCapture = await installFakeHost(page, emptyState(), { fonts: true });
  await openApp(page, undefined, { fonts: true });
  await freezeClock(page);
  await expect(page.getByText(t('feed.empty'), { exact: false })).toBeVisible();
  await checkFeedLayout(page);
  await assertNoUnhandledCalls(page);
  consoleCapture.assertClean();
});

test('connected creator feed', async ({ page }) => {
  const consoleCapture = await installFakeHost(page, connectedCreatorState(), { fonts: true });
  await openApp(page, undefined, { fonts: true });
  await freezeClock(page);
  await expect(page.getByRole('navigation', { name: 'Main Navigation' })).toBeVisible();
  await checkFeedLayout(page);
  await assertNoUnhandledCalls(page);
  consoleCapture.assertClean();
});

// One boot covers the three sonicboom-connected captures by navigating
// between them; screenshot names stay the pinned baselines.
test('sonicboom connected: connections, connection success, plugins', async ({ page }) => {
  const consoleCapture = await installFakeHost(page, sonicboomConnectedState(), { fonts: true });
  await openApp(page, undefined, { fonts: true });
  await freezeClock(page);
  const evidence = process.env.TIKTOOLS_VISUAL_EVIDENCE === '1';
  async function capture(name: string) {
    if (evidence) {
      await page.screenshot({ path: 'test-results/connection-flow/' + name + '.png', animations: 'disabled' });
    }
  }
  try {
    await test.step('connections page', async () => {
      await page.getByRole('link', { name: t('navigation.connections') }).click();
      await expect(page.getByText(t('connections.servers.title'))).toBeVisible();
      await capture('connections');
      await expect(page).toHaveScreenshot('connections.png', { fullPage: true });
    });
    await test.step('plugin connection success', async () => {
      await page.getByRole('button', { name: /SonicBoom Server/ }).click();
      await expect(page.getByText('Connected in 12 ms')).toBeVisible();
      const urlField = page.locator(SEL.pluginServerInput).first();
      await expect(urlField).toHaveValue('http://127.0.0.1:17842');
      await capture('plugin-connection-success');
      await expect(page).toHaveScreenshot('plugin-connection-success.png', { fullPage: true });
    });
    await test.step('plugins page', async () => {
      await page.getByRole('link', { name: 'Plugins' }).click();
      await expect(page.getByRole('heading', { name: 'Plugins' }).first()).toBeVisible();
      await capture('plugins');
      await expect(page).toHaveScreenshot('plugins.png', { fullPage: true });
    });
  } catch (error) {
    if (!page.isClosed()) await capture('failure').catch(() => undefined);
    throw error;
  }
  await assertNoUnhandledCalls(page);
  consoleCapture.assertClean();
});

test('plugin declarative form', async ({ page }) => {
  const consoleCapture = await installFakeHost(page, formPageState(), { fonts: true });
  await openApp(page, undefined, { fonts: true });
  await freezeClock(page);
  await page.getByRole('link', { name: 'Server settings' }).click();
  await expect(page.getByRole('heading', { name: 'Server settings' }).first()).toBeVisible();
  await expect(page).toHaveScreenshot('plugin-form.png', { fullPage: true });
  await assertNoUnhandledCalls(page);
  consoleCapture.assertClean();
});

test('plugin dynamic list', async ({ page }) => {
  const consoleCapture = await installFakeHost(page, listPageState(), { fonts: true });
  await openApp(page, undefined, { fonts: true });
  await freezeClock(page);
  await page.getByRole('link', { name: 'Voices' }).click();
  await expect(page.getByText('M1').first()).toBeVisible();
  await expect(page).toHaveScreenshot('plugin-list.png', { fullPage: true });
  await assertNoUnhandledCalls(page);
  consoleCapture.assertClean();
});

test('legacy plugin panel note', async ({ page }) => {
  const consoleCapture = await installFakeHost(page, ttsPageState(), { fonts: true });
  await openApp(page, undefined, { fonts: true });
  await freezeClock(page);
  await page.getByRole('link', { name: PLUGIN_TITLE.tts }).click();
  await expect(page.getByText('This panel moved to the plugin view.')).toBeVisible();
  await expect(page).toHaveScreenshot('plugin-legacy-note.png', { fullPage: true });
  await assertNoUnhandledCalls(page);
  consoleCapture.assertClean();
});

test('plugin inline frame', async ({ page }) => {
  const consoleCapture = await installFakeHost(page, webviewPageState(), { fonts: true });
  await installPluginUiOverride(page);
  await routePluginFixture(page);
  await openApp(page, undefined, { fonts: true });
  await freezeClock(page);
  await page.getByRole('link', { name: PLUGIN_TITLE.tts }).click();
  const frame = page.frameLocator(SEL.pluginFrame);
  await expect(frame.locator('#server')).toHaveText('http://127.0.0.1:17842', { timeout: WAIT_MS.frame });
  await expect(page).toHaveScreenshot('plugin-inline.png', { fullPage: true });
  await assertNoUnhandledCalls(page);
  consoleCapture.assertClean();
});

test('plugin connection error', async ({ page }) => {
  const consoleCapture = await installFakeHost(page, sonicboomDisconnectedState(), { fonts: true });
  await openApp(page, undefined, { fonts: true });
  await freezeClock(page);
  await page.getByRole('link', { name: t('navigation.connections') }).click();
  await page.getByRole('button', { name: /SonicBoom Server/ }).click();
  await page.getByRole('button', { name: 'Connect SonicBoom' }).click();
  await expect(page.getByText('Connection failed')).toBeVisible();
  await expect(page.getByText('connection refused', { exact: false }).first()).toBeVisible();
  await expect(page).toHaveScreenshot('plugin-connection-error.png', { fullPage: true });
  await assertNoUnhandledCalls(page);
  consoleCapture.assertClean();
});

test('light theme inline frame', async ({ page }) => {
  const consoleCapture = await installFakeHost(page, webviewPageState(), { theme: 'light', fonts: true });
  await installPluginUiOverride(page);
  await routePluginFixture(page);
  await openApp(page, undefined, { fonts: true });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await freezeClock(page);
  await page.getByRole('link', { name: PLUGIN_TITLE.tts }).click();
  const frame = page.frameLocator(SEL.pluginFrame);
  await expect(frame.locator('#server')).toHaveText('http://127.0.0.1:17842', { timeout: WAIT_MS.frame });
  await expect(page).toHaveScreenshot('plugin-inline-light.png', { fullPage: true });
  await assertNoUnhandledCalls(page);
  consoleCapture.assertClean();
});

test('Spanish locale inline frame', async ({ page }) => {
  const consoleCapture = await installFakeHost(page, webviewPageState(), { locale: 'es', fonts: true });
  await installPluginUiOverride(page);
  await routePluginFixture(page);
  await openApp(page, undefined, { fonts: true });
  await freezeClock(page);
  await page.getByRole('link', { name: PLUGIN_TITLE.tts }).click();
  await expect(page.getByRole('button', { name: te('plugins.page.openWindow') })).toBeVisible();
  const frame = page.frameLocator(SEL.pluginFrame);
  await expect(frame.locator('#server')).toHaveText('http://127.0.0.1:17842', { timeout: WAIT_MS.frame });
  await expect(page).toHaveScreenshot('plugin-inline-es.png', { fullPage: true });
  await assertNoUnhandledCalls(page);
  consoleCapture.assertClean();
});

test('connection-only plugin page is hidden from nav', async ({ page }) => {
  const consoleCapture = await installFakeHost(page, connectionPageState(), { fonts: true });
  await openApp(page, undefined, { fonts: true });
  await freezeClock(page);
  await expect(page.getByRole('link', { name: 'Connection', exact: true })).toHaveCount(0);
  await page.getByRole('link', { name: t('navigation.connections') }).click();
  await expect(page.getByText(t('connections.servers.title'))).toBeVisible();
  await expect(page).toHaveScreenshot('connections-only-hidden.png', { fullPage: true });
  await assertNoUnhandledCalls(page);
  consoleCapture.assertClean();
});
