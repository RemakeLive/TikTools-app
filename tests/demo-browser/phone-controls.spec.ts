import { expect, test } from '@playwright/test';
import { demoTestId } from '../../src/web/demo/test-ids.ts';

test.use({ viewport: { width: 390, height: 740 }, isMobile: true, hasTouch: true });

test('leaving the demo controls by keyboard reveals the focused workspace button', async ({ page }) => {
  await page.goto('/TikTools-app/demo/?scenario=feed&locale=en');
  const trigger = page.getByTestId(demoTestId.openControls);
  const dock = page.getByTestId(demoTestId.controlsPanel);
  await trigger.click();
  await expect(dock).toBeVisible();
  const more = page.getByTestId(demoTestId.more);
  await expect(more).toBeEnabled();
  await more.focus();
  await expect(more).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(dock).toBeHidden();
  await expect(trigger).toHaveAttribute('aria-expanded', 'false');
  expect(await page.evaluate(() => Boolean(document.activeElement?.closest('.app-layout')))).toBe(true);
});

test('resizing from desktop keeps the phone controls interactive', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/TikTools-app/demo/?scenario=feed&locale=en');
  const more = page.getByTestId(demoTestId.more);
  await expect(more).toBeVisible();
  await expect(page.getByRole('button', { name: /^Diagnostics/ })).toBeInViewport();
  await page.setViewportSize({ width: 390, height: 740 });
  await page.getByTestId(demoTestId.openControls).click();
  await expect(page.getByTestId(demoTestId.controlsPanel).getByTestId(demoTestId.more)).toBeInViewport();
  await more.click();
  await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(more).toBeVisible();
  expect(errors).toEqual([]);
});
