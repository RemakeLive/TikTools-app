import { expect, test } from '@playwright/test';
import { demoTestId } from '../../src/web/demo/test-ids.ts';

test('old LIVE links open the fictional demo with networking disabled', async ({ page }) => {
  await page.goto('/remakelive-studio/demo/?locale=en&live=1&scenario=connection#/connections');
  await expect(page.getByRole('button', { name: 'Connect', exact: true })).toBeVisible();
  expect(new URL(page.url()).searchParams.has('live')).toBe(false);
  await expect(page.getByTestId(demoTestId.liveToggle)).toHaveCount(0);
  const policy = page.locator('meta[http-equiv="Content-Security-Policy"]');
  await expect(policy).toHaveAttribute('content', /connect-src 'none';/);
});

test('preview presentation does not offer a real-LIVE toggle', async ({ page }) => {
  await page.goto('/remakelive-studio/demo/?locale=en&preview=1');
  await expect(page.getByRole('button', { name: 'Connect', exact: true })).toBeVisible();
  await expect(page.getByTestId(demoTestId.liveToggle)).toHaveCount(0);
});
