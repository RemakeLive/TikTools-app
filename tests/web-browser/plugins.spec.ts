import { expect, test } from '@playwright/test';

const entry = '/TikTools-app/app/?locale=en';

test('web plugins install in an opaque sandbox and desktop plugins stay locked', async ({ page }) => {
  await page.goto(entry);
  await page.getByLabel('Email').fill('creator@example.test');
  await page.getByLabel('Password').fill('web-test-password');
  await page.getByRole('button', { name: 'Sign in' }).click();

  const hotkeys = page.locator('[data-plugin-id="hotkeys"]');
  await expect(hotkeys).toHaveAttribute('data-locked', 'true');
  await expect(hotkeys.getByText('This plugin needs the desktop app.')).toBeVisible();
  await expect(hotkeys.getByRole('link', { name: 'Download the desktop app' })).toHaveAttribute(
    'href',
    'https://github.com/RemakeLive/TikTools-app/releases',
  );
  await expect(hotkeys.getByRole('button', { name: 'Install' })).toBeDisabled();

  for (const id of ['minecraft', 'peak', 'repo.game', 'sonora', 'local-actions']) {
    await expect(page.locator(`[data-plugin-id="${id}"]`)).toHaveAttribute('data-locked', 'true');
  }

  const declarative = page.locator('[data-plugin-id="overlay.declarative"]');
  await expect(declarative.getByText('Declarative overlays are not available in the web app yet.')).toBeVisible();
  await expect(declarative.getByRole('button', { name: 'Install' })).toBeDisabled();
  await expect(page.locator('[data-stage-alerts]')).toHaveCount(0);

  await page.locator('[data-plugin-id="tiktools.stage-alerts"]').getByRole('button', { name: 'Install' }).click();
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
