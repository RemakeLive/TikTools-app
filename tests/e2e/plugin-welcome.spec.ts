import { expect, test } from '@playwright/test';
import { installFakeHost, openApp, readHostState } from './fixtures/tiktools-host.ts';
import { emptyState } from './fixtures/states.ts';
import { ROUTE } from '../shared/index.ts';
import { translator } from '../../src/web/shared/i18n/test-message.ts';

const t = translator();

test('a new desktop profile can skip, reopen and review the optional package without installing', async ({ page }) => {
  await installFakeHost(page, emptyState(), { locale: 'en' });
  await page.addInitScript(() => { window.__tiktools_first_run__ = true; });
  await openApp(page);
  const welcome = page.getByRole('dialog', { name: t('pluginWelcome.title') });
  await expect(welcome).toContainText('Overlays');
  await welcome.getByRole('button', { name: t('pluginWelcome.skip') }).click();
  await expect(welcome).toBeHidden();
  // Navigation resets the fake host, so inspect the initial session before leaving it.
  const skipped = await readHostState(page);
  expect(skipped.calls.filter(call => /install|enable|^widgets\.|^registry\.package$/.test(call.method))).toEqual([]);
  await openApp(page, ROUTE.plugins);
  await expect(welcome).toBeHidden();
  expect((await readHostState(page)).calls.some(call => call.method === 'registry.package')).toBe(false);
  await page.locator('[data-guide="plugins-more"]').click();
  await page.getByText(t('pluginWelcome.title'), { exact: true }).click();
  await welcome.getByRole('button', { name: t('pluginWelcome.view') }).click();
  await expect.poll(async () => (await readHostState(page)).calls.find(call => call.method === 'registry.package')?.params)
    .toEqual({ id: 'tiktools.event-gateway', registry: 'official' });
  expect((await readHostState(page)).calls.filter(call => /install|enable|^widgets\./.test(call.method))).toEqual([]);
});

test('an existing desktop profile has no welcome prompt', async ({ page }) => {
  await installFakeHost(page, emptyState(), { locale: 'en' });
  await openApp(page);
  await expect(page.getByRole('dialog', { name: t('pluginWelcome.title') })).toHaveCount(0);
});

test('desktop still exposes the built-in Gateway editor after opening an existing profile', async ({ page }) => {
  await installFakeHost(page, emptyState(), { locale: 'en' });
  await openApp(page);
  const gateway = page.locator('#app-sidebar').getByRole('link', { name: t('navigation.gateway'), exact: true });
  await expect(gateway).toBeVisible();
  await gateway.click();
  await expect(page.getByRole('tab', { name: t('overlays.widgets'), exact: true })).toBeVisible();
});
