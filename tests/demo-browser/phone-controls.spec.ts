import { expect, test } from '@playwright/test';
import { demoTestId } from '../../src/web/demo/test-ids.ts';

test.use({ viewport: { width: 390, height: 740 }, isMobile: true, hasTouch: true });

test('leaving the demo controls by keyboard reveals the focused workspace button', async ({ page }) => {
  await page.goto('/TikTools-app/demo/?scenario=feed&locale=en');
  const trigger = page.getByTestId(demoTestId.openControls);
  const dock = page.getByTestId(demoTestId.controlsPanel);
  await trigger.click();
  await expect(dock).toBeVisible();
  await page.getByTestId(demoTestId.more).focus();
  await page.keyboard.press('Tab');
  await expect(dock).toBeHidden();
  await expect(trigger).toHaveAttribute('aria-expanded', 'false');
  expect(await page.evaluate(() => Boolean(document.activeElement?.closest('.app-layout')))).toBe(true);
});
