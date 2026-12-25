import { expect, test } from '@playwright/test';
import { testMessage } from '../../src/web/shared/i18n/test-message.ts';
import { ROUTE } from '../shared/index.ts';
import { assertNoUnhandledCalls, installFakeHost, openApp } from './fixtures/tiktools-host.ts';
import { emptyState } from './fixtures/states.ts';

for (const locale of ['es', 'fr', 'en', 'pt', 'ja', 'zh'] as const) {
  test(`analytics keeps the range, title and tabs separate in ${locale}`, async ({ page }) => {
    await installFakeHost(page, emptyState(), { locale });
    await openApp(page, ROUTE.analytics);
    const panel = page.locator('.analytics-page');
    const picker = panel.locator('.range-bar__select');
    const tabs = panel.getByRole('tab');
    await expect(tabs).toHaveCount(3);
    for (const width of [1440, 773, 693, 391, 320, 1440]) {
      await page.setViewportSize({ width, height: 850 });
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const heading = await panel.locator('.analytics-page__heading').boundingBox();
      const range = await panel.locator('.range-bar').boundingBox();
      const list = await panel.getByRole('tablist').boundingBox();
      if (!heading || !range || !list) throw new Error('Missing analytics controls');
      expect(heading.x + heading.width).toBeLessThanOrEqual(range.x);
      expect(range.y + range.height <= list.y || range.x + range.width <= list.x).toBe(true);
      expect(Math.max(list.x + list.width, range.x + range.width)).toBeLessThanOrEqual(width);
      const tops = await tabs.evaluateAll(items => items.map(item => item.getBoundingClientRect().top));
      expect(new Set(tops).size).toBe(1);
      if (width === 1440) await expect(panel.locator('.range-bar .base-segmented')).toBeVisible();
      if (width === 391) await expect(picker).toBeVisible();
    }
    await page.setViewportSize({ width: 320, height: 850 });
    await picker.click();
    await page.getByRole('option', { name: testMessage(locale, 'analytics.ranges.custom') }).click();
    const dialog = panel.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('input[type="date"]')).toHaveCount(2);
    const bounds = await dialog.locator('input').evaluateAll(fields => fields.map(field => field.getBoundingClientRect()));
    for (const field of bounds) {
      expect(field.left).toBeGreaterThanOrEqual(0);
      expect(field.right).toBeLessThanOrEqual(320);
      expect(field.width).toBeGreaterThan(100);
    }
    await assertNoUnhandledCalls(page);
  });
}

test('the compact range picker keeps custom dates when the presets return', async ({ page }) => {
  await installFakeHost(page, emptyState(), { locale: 'es' });
  await openApp(page, ROUTE.analytics);
  const panel = page.locator('.analytics-page');
  const preset = panel.getByRole('radio', { checked: true });
  await preset.focus();
  await page.setViewportSize({ width: 391, height: 850 });
  const trigger = panel.locator('.range-bar__select .base-combo-box__trigger');
  await expect(trigger).toBeFocused();
  await trigger.click();
  await page.getByRole('option', { name: testMessage('es', 'analytics.ranges.custom') }).click();
  const dialog = panel.getByRole('dialog');
  await expect(dialog).toBeVisible();
  const box = await dialog.boundingBox();
  if (!box) throw new Error('Missing custom date dialog');
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(391);
  const start = dialog.locator('input[type="date"]').first();
  await start.fill('2025-01-01');
  await page.setViewportSize({ width: 1440, height: 850 });
  await expect(panel.locator('.range-bar .base-segmented')).toBeVisible();
  await expect(start).toHaveValue('2025-01-01');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await page.setViewportSize({ width: 391, height: 850 });
  await expect(trigger).toBeVisible();
  await trigger.focus();
  await expect(trigger).toBeFocused();
  await page.setViewportSize({ width: 1440, height: 850 });
  await expect(preset).toBeFocused();
  await assertNoUnhandledCalls(page);
});
