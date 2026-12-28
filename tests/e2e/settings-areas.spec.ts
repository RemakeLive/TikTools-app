import { expect, test } from '@playwright/test';

import { installFakeHost, openApp, readHostState } from './fixtures/tiktools-host.ts';
import { emptyState, sonicboomConnectedState } from './fixtures/states.ts';
import { translator } from '../../src/web/shared/i18n/test-message.ts';
import { ROUTE, RPC } from '../shared/index.ts';

const t = translator();

/**
 * Every area owns its own settings; Settings keeps only the application-level ones. Old
 * `/settings?section=...` links land on the area that now owns the option.
 */

test('Settings keeps only application sections, with a language picker', async ({ page }) => {
  const consoleCapture = await installFakeHost(page, emptyState());
  await openApp(page, ROUTE.settings);
  await expect(page.getByRole('tab')).toHaveText([t('settingsLayout.labels.general'), t('settingsLayout.labels.account')]);
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(0);
  await expect(page.getByText(t('packages.sources.allowSideload'))).toHaveCount(0);
  const language = page.getByRole('combobox', { name: t('settings.language.label') });
  await expect(language).toHaveValue(t('menu.languages.en'));
  await language.fill('fra');
  await expect(page.getByRole('option')).toHaveText([new RegExp(t('menu.languages.fr'))]);
  consoleCapture.assertClean();
});

test('phone settings keep navigation in view while scrolling and preserve arrow key navigation', async ({ page }) => {
  const capture = await installFakeHost(page, emptyState());
  await page.setViewportSize({ width: 320, height: 568 });
  await openApp(page, ROUTE.settings);
  const tabs = page.getByRole('tablist', { name: t('settingsLayout.section') });
  const general = tabs.getByRole('tab', { name: t('settingsLayout.labels.general') });
  const account = tabs.getByRole('tab', { name: t('settingsLayout.labels.account') });
  const groups = page.locator('.settings-page__content');
  await page.getByRole('heading', { name: t('appUpdater.title') }).scrollIntoViewIfNeeded();
  await expect(general).toBeInViewport();
  expect(await groups.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
  await general.press('ArrowRight');
  await expect(account).toBeFocused();
  await expect(account).toHaveAttribute('aria-selected', 'true');
  await account.press('ArrowLeft');
  await expect(general).toBeFocused();
  await expect(page.locator('#settings-language')).toBeInViewport();
  capture.assertClean();
});

test('the old globals link lands on Automations > Variables and saves through the same contract', async ({ page }) => {
  const state = emptyState();
  state.globals = { commandPort: '46665' };
  const consoleCapture = await installFakeHost(page, state);
  await openApp(page, ROUTE.settingsGlobals);
  await expect(page).toHaveURL(/#\/automations/);
  await expect(page.getByRole('tab', { name: t('automations.library.variables') })).toHaveAttribute('aria-selected', 'true');
  const value = page.getByRole('textbox', { name: t('globals.value') });
  await expect(value).toHaveValue('46665');
  await value.fill('25575');
  await page.getByRole('button', { name: t('globals.save') }).click();
  await expect.poll(async () => (await readHostState(page)).globals?.['commandPort']).toBe('25575');
  consoleCapture.assertClean();
});

// The redirect map itself is unit-pinned (legacy-settings.test.ts); this
// boot only proves the old link lands on the owning area.
test('the old plugin updates link lands on the plugin preferences', async ({ page }) => {
  const consoleCapture = await installFakeHost(page, sonicboomConnectedState());
  await openApp(page, ROUTE.settingsPlugins);
  await expect(page).toHaveURL(/#\/plugins/);
  await expect(page.getByText(t('packages.sources.allowSideload'))).toBeVisible();
  consoleCapture.assertClean();
});

test('Cloud areas appear in their own page only when the host announces them', async ({ page }) => {
  const state = emptyState();
  state.announcedMethods = [RPC.bundlesPackagesPreflight, RPC.integrationsConnections];
  await installFakeHost(page, state);
  await openApp(page, ROUTE.automationsCloud);
  const filters = page.getByRole('form', { name: t('cloudLibrary.title') });
  await expect(filters.getByRole('searchbox')).toBeVisible();
  await expect(filters.getByRole('button', { name: t('cloudLibrary.search') })).toBeEnabled();
  await page.getByRole('button', { name: 'Close' }).first().click();
  await page.goto(ROUTE.connections);
  await expect(page.getByRole('button', { name: t('connections.tabs.webhooks') })).toBeVisible();
});

test('without announcements the Cloud areas stay hidden', async ({ page }) => {
  await installFakeHost(page, emptyState());
  await openApp(page, ROUTE.connections);
  await expect(page.getByRole('button', { name: t('connections.tabs.webhooks') })).toHaveCount(0);
});

test('appearance presets and accent swatches persist on desktop and mobile', async ({ page }) => {
  const consoleCapture = await installFakeHost(page, emptyState());
  await openApp(page, ROUTE.settings);
  const root = page.locator('html');
  const theme = page.locator('#settings-theme');
  const accent = page.locator('#settings-accent');
  const options = page.getByRole('option');
  const emerald = t('settingsLayout.appearance.themes.emerald');
  const violet = t('settingsLayout.appearance.accents.7c3aed');

  await theme.click();
  await expect(options).toHaveCount(27);
  await expect(options.locator('.settings-page__swatch')).toHaveCount(27);
  await page.getByRole('option', { name: emerald, exact: true }).click();
  await expect(root).toHaveAttribute('data-appearance', 'emerald');
  await expect(root).toHaveCSS('--color-accent', '#10b981');

  await accent.click();
  await expect(options).toHaveCount(8);
  await expect(options.locator('.settings-page__swatch')).toHaveCount(8);
  await page.getByRole('option', { name: violet, exact: true }).click();
  await expect(root).toHaveCSS('--color-accent', '#7c3aed');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await expect(theme).toBeInViewport();
  await expect(accent).toBeInViewport();
  await expect(theme).toContainText(emerald);
  await expect(accent).toContainText(violet);
  await expect(root).toHaveCSS('--color-accent', '#7c3aed');

  await theme.click();
  await page.getByRole('option', { name: t('settingsLayout.appearance.light'), exact: true }).click();
  await expect(root).toHaveAttribute('data-theme', 'light');
  await expect(root).not.toHaveAttribute('data-appearance', /.+/);
  await expect(accent).toContainText(t('settingsLayout.appearance.themeDefault'));
  consoleCapture.assertClean();
});

test('the command palette routes by keyboard and resets an empty search', async ({ page }) => {
  const capture = await installFakeHost(page, emptyState());
  await openApp(page);
  await page.keyboard.press('Control+k');
  const search = page.getByRole('combobox', { name: t('settingsLayout.workspace.palette') });
  await expect(search).toBeFocused();
  await search.fill('no-such-page');
  await expect(page.getByText(t('settingsLayout.workspace.empty'))).toBeVisible();
  await search.fill(t('navigation.settings'));
  await search.press('ArrowDown');
  await search.press('Enter');
  await expect(page).toHaveURL(/#\/settings/);
  await page.keyboard.press('Meta+k');
  await expect(search).toHaveValue('');
  await page.keyboard.press('Escape');
  await expect(search).toBeHidden();
  capture.assertClean();
});

test('gallery previews, exports and validates a custom theme on a phone', async ({ page }) => {
  const capture = await installFakeHost(page, emptyState());
  await page.setViewportSize({ width: 360, height: 640 });
  await openApp(page, ROUTE.settings);
  const button = (key: string) => page.getByRole('button', { name: t('settingsLayout.workspace.' + key) });
  await button('gallery').click();
  const gallery = page.locator('.appearance-gallery');
  await expect(gallery.locator('[data-preset]')).toHaveCount(27);
  expect(await gallery.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await gallery.locator('[data-preset="emerald"]').click();
  await button('customize').click();
  await page.locator('#theme-radius').press('End');
  const root = page.locator('html');
  await expect(root).toHaveCSS('--radius-md', '24px');
  await button('exportJson').click();
  const json = page.locator('#theme-json');
  const previous = await json.inputValue();
  await json.fill('{"version":2}');
  await button('importJson').click();
  await expect(page.getByText(t('settingsLayout.workspace.invalid'))).toBeVisible();
  await expect(root).toHaveCSS('--radius-md', '24px');
  await button('restore').click();
  await expect(root).toHaveCSS('--radius-md', '3px');
  await json.fill(previous);
  await button('importJson').click();
  await expect(json).toBeHidden();
  await page.reload();
  await expect(root).toHaveAttribute('data-appearance', 'emerald');
  await expect(root).toHaveCSS('--radius-md', '24px');
  capture.assertClean();
});
