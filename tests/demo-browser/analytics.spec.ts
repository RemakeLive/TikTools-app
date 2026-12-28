import { expect, test } from '@playwright/test';
import { supportedLocales } from '../../src/web/shared/i18n/supported-locales.ts';

for (const locale of supportedLocales) {
  test(`analytics keeps the chart, metrics and rankings usable at phone width in ${locale}`, async ({ page }) => {
    const panel = page.locator('.analytics-page');
    const overview = panel.locator('.analytics-page__tab');
    const metrics = overview.locator('[data-guide="analytics-metrics"]');
    const plot = overview.locator('[data-guide="analytics-activity"] [role="slider"]');
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`/remakelive-studio/demo/?scenario=analytics&locale=${locale}`);

    await test.step('show all five metrics and inspect the activity chart', async () => {
      await expect(metrics.getByRole('listitem')).toHaveCount(5);
      await expect(plot).toBeVisible();
      await plot.press('End');
      await expect(plot).toHaveAttribute('aria-valuenow', '7');
      await plot.press('Home');
      await expect(plot).toHaveAttribute('aria-valuenow', '1');
      await expect(plot.locator('.rm-chart-tooltip')).toBeVisible();
    });
    await test.step('fit the overview and its compact selector without page-wide scrolling', async () => {
      await page.setViewportSize({ width: 320, height: 720 });
      await expect(overview.locator('.icon-select')).toBeVisible();
      await expect.poll(() => overview.evaluate(element => element.scrollWidth - element.clientWidth)).toBe(0);
      await expect.poll(() => panel.getByRole('tablist').evaluate(element => element.scrollWidth - element.clientWidth)).toBe(0);
      await expect(plot).toBeVisible();
    });
    await test.step('open the full ranking and sort it on the phone', async () => {
      await overview.locator('.base-panel__actions button').last().click();
      const ranking = panel.locator('[data-guide="analytics-contributors"]');
      await expect(ranking.getByRole('searchbox')).toBeVisible();
      const header = ranking.getByRole('columnheader').first();
      await header.getByRole('button').click();
      await expect(header).toHaveAttribute('aria-sort', 'ascending');
    });
  });
}
