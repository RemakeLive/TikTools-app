import { expect, test } from '@playwright/test';

const demo = '/TikTools-app/demo/?locale=es&scenario=connection';

test('the real login replaces the standalone demo in the same tab and keeps the locale', async ({ page, context }) => {
  await page.setViewportSize({ width: 390, height: 740 });
  await page.goto(demo);
  const entry = page.getByRole('button', { name: 'Ir a la app' });
  await expect(entry).toBeInViewport();
  await entry.click();
  const access = page.frameLocator('iframe.demo-app-access');
  await expect(access.locator('input[type=email]')).toBeVisible();
  await expect(page.locator('input[type=email]')).toHaveCount(0);
  await page.evaluate(() => window.postMessage('tiktools:workspace-ready', location.origin));
  await access.locator('input[type=email]').fill('creator@example.test');
  await access.locator('input[type=password]').fill('web-test-password');
  await access.locator('button[type=submit]').click();
  await expect(page).toHaveURL(/\/TikTools-app\/app\/\?locale=es$/);
  await expect(page.locator('[data-live-empty]')).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  await expect(page.locator('#demo-controls, [data-demo], .demo-dock, .demo-app-access')).toHaveCount(0);
  await expect(page.getByText('Datos ficticios')).toHaveCount(0);
  await expect(page.getByText('demo_creator')).toHaveCount(0);
  expect(context.pages()).toHaveLength(1);
  await page.reload();
  await expect(page.locator('[data-live-empty]')).toBeVisible();
  expect(await page.locator('#app').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
});
