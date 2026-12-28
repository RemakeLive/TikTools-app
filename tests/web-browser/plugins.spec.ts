import { expect, test } from '@playwright/test';
import { openTab, openController } from './workspace.ts';

test('web plugins install in an opaque sandbox and desktop plugins stay locked', async ({ page }) => {
  await openController(page);
  await openTab(page, 'Plugins');

  const hotkeys = page.locator('[data-plugin-id="hotkeys"]');
  const search = page.locator('.plugin-catalog__search input');
  await search.fill('stage');
  await expect(hotkeys).toHaveCount(0);
  await expect(page.locator('[data-plugin-id="tiktools.stage-alerts"]')).toBeVisible();
  await search.clear();
  await expect(page.locator('[data-guide="plugins-install"]')).toHaveCount(0);
  await expect(hotkeys).toHaveAttribute('data-locked', 'true');
  await expect(hotkeys.getByRole('button')).toHaveAttribute('title', 'This plugin needs the desktop app.');
  const download = page.getByRole('link', { name: 'Download the desktop app' });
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
