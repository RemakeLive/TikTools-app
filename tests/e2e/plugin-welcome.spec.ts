import { expect, test } from '@playwright/test';
import { installPluginUiOverride } from './fixtures/plugin-frame.ts';
import { emitTopic, installFakeHost, openApp, readHostState, writeHostState } from './fixtures/tiktools-host.ts';
import { emptyState } from './fixtures/states.ts';
import { ROUTE, TOPIC } from '../shared/index.ts';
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

test('an existing desktop profile has no welcome prompt or built-in gateway entry', async ({ page }) => {
  await installFakeHost(page, emptyState(), { locale: 'en' });
  await openApp(page, '/#/overlays');
  await expect(page).toHaveURL(/#\/feed$/);
  await expect(page.getByRole('dialog', { name: t('pluginWelcome.title') })).toHaveCount(0);
  await expect(page.getByRole('link', { name: /gateway|overlays|OBS/i })).toHaveCount(0);
  expect((await readHostState(page)).calls.filter(call => /^widgets\.|^bundles\.overlays\./.test(call.method))).toEqual([]);
});

test('only the installed webview descriptor supplies the Overlays navigation entry', async ({ page }) => {
  await installFakeHost(page, emptyState(), { locale: 'en' });
  await installPluginUiOverride(page);
  await page.route('**/__plugin-fixture/tiktools.event-gateway/index.html*', route =>
    route.fulfill({ contentType: 'text/html', body: '<p>Plugin fixture</p>' }));
  await openApp(page);
  const link = page.getByRole('link', { name: 'Overlays', exact: true });
  await expect(link).toHaveCount(0);
  const state = await readHostState(page);
  const pluginId = 'tiktools.event-gateway';
  state.automationSnapshot.plugins = [{
    installed: true, enabled: true, available: true, running: true,
    descriptor: {
      id: pluginId, name: { default: 'Event Gateway' }, version: '1.0.0', source: 'user',
      description: { default: 'Test package' }, dependency: { default: '' },
      permissions: [], actionTypeIds: [], eventTypeIds: [],
    },
  }];
  state.automationSnapshot.pluginUis = [{
    pluginId, apiVersion: 1, mode: 'webview', entry: 'ui/index.html',
    pages: [{ id: 'overlays', title: { default: 'Overlays' }, icon: 'layers' }],
  }];
  await writeHostState(page, state);
  await emitTopic(page, TOPIC.workflowChanged, {});
  await link.click();
  await expect(page).toHaveURL(/#\/plugins\/tiktools\.event-gateway\/overlays$/);
  await expect(page.frameLocator('iframe.plugin-frame').getByText('Plugin fixture')).toBeVisible();
  const removed = await readHostState(page);
  removed.automationSnapshot.plugins = [];
  removed.automationSnapshot.pluginUis = [];
  await writeHostState(page, removed);
  await emitTopic(page, 'plugin.uninstalled', { pluginId });
  await expect(link).toHaveCount(0);
  await expect(page.locator('iframe.plugin-frame')).toHaveCount(0);
});

test('an existing profile does not open the plugin page from a stale bookmark when the package is absent', async ({ page }) => {
  await installFakeHost(page, emptyState(), { locale: 'en' });
  await openApp(page, '/#/plugins/tiktools.event-gateway/overlays');
  await expect(page.locator('#app-sidebar').getByRole('link', { name: /gateway|overlays/i })).toHaveCount(0);
  await expect(page.locator('iframe.plugin-frame')).toHaveCount(0);
  expect((await readHostState(page)).calls.filter(call => /install|enable|^widgets\./.test(call.method))).toEqual([]);
});
