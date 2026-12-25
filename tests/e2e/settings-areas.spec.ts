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
  await expect(page.getByRole('heading', { name: t('cloudLibrary.title'), level: 3 })).toBeVisible();
  await page.getByRole('button', { name: 'Close' }).first().click();
  await page.goto(ROUTE.connections);
  await expect(page.getByRole('button', { name: t('connections.tabs.webhooks') })).toBeVisible();
});

test('without announcements the Cloud areas stay hidden', async ({ page }) => {
  await installFakeHost(page, emptyState());
  await openApp(page, ROUTE.connections);
  await expect(page.getByRole('button', { name: t('connections.tabs.webhooks') })).toHaveCount(0);
});

test('appearance presets and accent swatches update the real app and persist after reload', async ({page}, info) => {
  const consoleCapture = await installFakeHost(page, emptyState());
  await openApp(page, ROUTE.settings);
  const root = page.locator('html');
  await page.locator('#settings-theme').click();
  await expect(page.getByRole('option')).toHaveCount(11);
  await expect(page.getByRole('option').locator('.settings-page__swatch')).toHaveCount(11);
  await page.screenshot({path:info.outputPath('appearance-themes.png')});
  await page.getByRole('option',{name:'Emerald',exact:true}).click();
  await expect(root).toHaveAttribute('data-appearance','emerald');
  await expect(root).toHaveCSS('--color-accent','#10b981');
  await page.locator('#settings-accent').click();
  await expect(page.getByRole('option')).toHaveCount(8);
  await page.screenshot({path:info.outputPath('appearance-accents.png')});
  await page.getByRole('option',{name:'Violet',exact:true}).click();
  await expect(root).toHaveCSS('--color-accent','#7c3aed');
  await page.reload();
  await expect(page.locator('#settings-theme')).toContainText('Emerald');
  await expect(page.locator('#settings-accent')).toContainText('Violet');
  await expect(root).toHaveCSS('--color-accent','#7c3aed');
  await page.screenshot({path:info.outputPath('appearance-emerald-violet.png')});
  await page.setViewportSize({width:390,height:844});
  await page.screenshot({path:info.outputPath('appearance-mobile.png')});
  await page.setViewportSize({width:1440,height:900});
  await page.locator('#settings-theme').click();
  await page.getByRole('option',{name:'Light',exact:true}).click();
  await expect(root).toHaveAttribute('data-theme','light');
  await expect(root).not.toHaveAttribute('data-appearance',/.+/);
  await expect(page.locator('#settings-accent')).toContainText('Theme default');
  consoleCapture.assertClean();
});
