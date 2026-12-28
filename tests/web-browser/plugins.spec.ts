import { expect, test } from '@playwright/test';
import { entry, openTab, openController } from './workspace.ts';

test('web plugins install in an opaque sandbox and desktop plugins stay locked', async ({ page }) => {
  await openController(page);
  await openTab(page, 'Plugins');

  const hotkeys = page.locator('[data-plugin-id="hotkeys"]');
  const search = page.locator('.plugin-catalog__search input');
  const download = page.getByRole('link', { name: 'Download the desktop app' });
  await search.fill('stage');
  await expect(hotkeys).toHaveCount(0);
  await expect(download).toHaveCount(0);
  await expect(page.getByRole('list', { name: 'Web plugins' })).toContainText('Stage Alerts');
  await expect(page.locator('[data-plugin-id="tiktools.stage-alerts"]')).toBeVisible();
  await search.clear();
  await expect(page.locator('[data-guide="plugins-install"]')).toHaveCount(0);
  await expect(hotkeys).toHaveAttribute('data-locked', 'true');
  await expect(hotkeys.getByRole('button')).toHaveAttribute('title', 'This plugin needs the desktop app.');
  await expect(page.getByRole('list', { name: 'Desktop only' })).toContainText('Hotkeys');
  await expect(download).toHaveCount(1);
  await expect(download).toHaveAttribute('href', 'https://github.com/RemakeLive/TikTools-app/releases');
  await expect(hotkeys.getByRole('button', { name: 'Install' })).toBeDisabled();

  for (const id of ['minecraft', 'peak', 'repo.game', 'sonora', 'local-actions']) {
    await expect(page.locator(`[data-plugin-id="${id}"]`)).toHaveAttribute('data-locked', 'true');
  }

  const declarative = page.locator('[data-plugin-id="overlay.declarative"]');
  await expect(declarative.getByText('Declarative overlays are not available in the web app yet.')).toBeVisible();
  await expect(declarative.getByRole('button', { name: 'Install' })).toBeDisabled();
  await expect(page.locator('[data-stage-alerts]')).toHaveCount(0);

  await page.locator('[data-plugin-id="tiktools.stage-alerts"]').getByRole('button', { name: /^(Install|Open)$/ }).click();
  const frame = page.locator('iframe[data-plugin-frame]');
  await expect(frame).toHaveAttribute('sandbox', 'allow-scripts');
  const plugin = page.frameLocator('iframe[data-plugin-frame]');
  await expect(plugin.getByRole('heading', { name: 'Stage Alerts' })).toBeVisible();
  expect(await plugin.locator('body').evaluate(() => window.origin)).toBe('null');
  expect(await plugin.locator('body').evaluate(() => {
    try {
      return localStorage.getItem('tiktools-session');
    } catch {
      return 'blocked';
    }
  })).toBe('blocked');
});

test('Spanish mobile catalog separates desktop downloads from browser plugins', async ({ page }) => {
  await openController(page);
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto(entry.replace('locale=en', 'locale=es'));
  await openTab(page, 'Plugins');
  const catalog = page.locator('.plugin-catalog__body');
  const download = catalog.getByRole('link', { name: 'Descargar la app de escritorio' });
  await expect(download).toHaveAttribute('target', '_blank');
  await expect(download).toHaveAttribute('rel', 'noopener noreferrer');
  await expect(catalog.getByRole('list', { name: 'Solo en escritorio' })).toContainText('Atajos de teclado');
  await expect(catalog.getByRole('list', { name: 'Plugins web' })).toContainText('Muestra alertas del directo');
  await download.focus();
  await expect(download).toBeFocused();
  await expect(download).toBeInViewport({ ratio: 1 });
  expect(await download.evaluate(link => link.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);
  expect(await catalog.evaluate(list => list.scrollWidth <= list.clientWidth)).toBe(true);
  await catalog.getByRole('button', { name: 'Automatizaciones' }).click();
  await expect(page.locator('.automations-page')).toBeVisible();
});

test('the account remembers browser plugins without downloading weights or auto-enabling ONNX', async ({ page }) => {
  const models: string[] = [];
  page.on('request', request => {
    if (/inference-worker|huggingface|\.wasm$/.test(request.url())) models.push(new URL(request.url()).pathname);
  });
  await openController(page);
  await openTab(page, 'Plugins');
  const listing = page.locator('[data-plugin-id="moderation"]');
  const install = listing.getByRole('button', { name: 'Install', exact: true });
  const open = listing.getByRole('button', { name: 'Open', exact: true });
  await install.click();
  const panel = page.locator('[data-inference="moderation"]');
  await expect(panel).toContainText('Event filters');
  await page.keyboard.press('Escape');
  await expect(open).toBeEnabled();
  await page.reload();
  await openTab(page, 'Plugins');
  await open.click();
  await expect(panel).toContainText('Download');
  await panel.getByRole('button', { name: 'Uninstall' }).click();
  await expect(install).toBeEnabled();
  await page.reload();
  await openTab(page, 'Plugins');
  await expect(install).toBeEnabled();
  expect(models).toEqual([]);
});
