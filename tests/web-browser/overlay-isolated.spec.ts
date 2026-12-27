import { expect, test } from '@playwright/test';

const entry = '/TikTools-app/app/?locale=en';

async function signInAndInstall(page: import('@playwright/test').Page) {
  await page.goto(entry);
  await page.getByLabel('Email').fill('creator@example.test');
  await page.getByLabel('Password').fill('web-test-password');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { name: 'Plugins' })).toBeVisible();
  await page.locator('[data-plugin-id="tiktools.stage-alerts"]').getByRole('button', { name: 'Install' }).click();
  await expect(page.locator('[data-stage-alerts]')).toBeVisible();
  await expect(page.locator('[data-overlay-url]')).toBeVisible();
}

test('an isolated overlay context receives Test alerts and reconnects after reload', async ({ page, browser }) => {
  await signInAndInstall(page);
  const overlayUrl = await page.locator('[data-overlay-url] input').inputValue();
  expect(overlayUrl).toContain('overlay.html#token=');
  expect(overlayUrl).not.toContain('Bearer');

  const isolated = await browser.newContext();
  const overlay = await isolated.newPage();
  await overlay.goto(overlayUrl);
  await expect(overlay.locator('body')).toHaveAttribute('data-ready', 'true');
  const preview = page.frameLocator('iframe[data-overlay-preview]');
  await expect(preview.locator('body')).toHaveAttribute('data-ready', 'true');
  await page.locator('[data-overlay-test]').getByRole('button').click();
  await expect(overlay.locator('[data-overlay-alert]')).toHaveText('Test alert');

  await expect(preview.locator('[data-overlay-alert]')).toHaveText('Test alert');
  await expect(page.frameLocator('[data-plugin-frame]').locator('#plugin-alert')).toHaveAttribute('data-stage', 'gift');
  await overlay.reload();
  await expect(overlay.locator('body')).toHaveAttribute('data-ready', 'true');
  await page.locator('[data-overlay-test]').getByRole('button').click();
  await expect(overlay.locator('[data-overlay-alert]')).toHaveText('Test alert');
  await page.locator('[data-overlay-rotate]').getByRole('button').click();
  await expect(page.locator('[data-overlay-url] input')).not.toHaveValue(overlayUrl);
  const rotated = await page.locator('[data-overlay-url] input').inputValue();
  await overlay.goto(rotated);
  await overlay.reload();
  await expect(overlay.locator('body')).toHaveAttribute('data-ready', 'true');
  await page.locator('[data-overlay-test]').getByRole('button').click();
  await expect(overlay.locator('[data-overlay-alert]')).toHaveText('Test alert');
  await isolated.close();
});

test('a revoked or invalid overlay token renders nothing and exposes no data', async ({ page, browser }) => {
  await signInAndInstall(page);
  const overlayUrl = await page.locator('[data-overlay-url] input').inputValue();
  await page.locator('[data-overlay-revoke]').getByRole('button').click();
  await expect(page.getByRole('status', { name: 'TikTools web' })).toHaveText('Overlay token revoked.');

  const isolated = await browser.newContext();
  const overlay = await isolated.newPage();
  await overlay.goto(overlayUrl);
  await page.locator('[data-overlay-test]').getByRole('button').click();
  await expect(overlay.locator('[data-overlay-alert]')).toHaveCount(0);
  await expect(overlay.locator('body')).not.toContainText('Test alert');
  await expect(overlay.locator('body')).not.toContainText('creator@example.test');

  const invalid = await isolated.newPage();
  await invalid.goto('/TikTools-app/app/overlay.html#token=deadbeef&relay=http://127.0.0.1:4180');
  await expect(invalid.locator('[data-overlay-alert]')).toHaveCount(0);
  await expect(invalid.locator('body')).not.toContainText('preferences');
  await isolated.close();
});
