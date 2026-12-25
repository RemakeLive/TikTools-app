import { expect, test } from '@playwright/test';
import { demoTestId } from '../../src/web/demo/test-ids.ts';

test('switches between a fictional tutorial and real-LIVE mode without invalid navigation', async ({ page }) => {
  await page.goto('/TikTools-app/demo/?locale=en&live=1&scenario=connection#/connections');
  await expect(page.getByTestId(demoTestId.liveToggle)).toBeVisible();
  await page.getByTestId(demoTestId.guide).click();
  await page.getByRole('button', { name: 'Start guide', exact: true }).click();
  await expect(page).toHaveURL(/tour=connection/);
  expect(new URL(page.url()).searchParams.has('live')).toBe(false);
  await expect(page.getByTestId(demoTestId.closeGuide)).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Close guide' }).click();
  await page.getByTestId(demoTestId.liveToggle).click();
  await expect(page).toHaveURL(/live=1/);
  expect(new URL(page.url()).searchParams.has('tour')).toBe(false);
  await expect(page.getByTestId(demoTestId.liveToggle)).toBeVisible();
});

test('preview presentation does not offer a real-LIVE toggle', async ({ page }) => {
  await page.goto('/TikTools-app/demo/?locale=en&preview=1');
  await expect(page.getByRole('button', { name: 'Connect', exact: true })).toBeVisible();
  await expect(page.getByTestId(demoTestId.liveToggle)).toHaveCount(0);
});
