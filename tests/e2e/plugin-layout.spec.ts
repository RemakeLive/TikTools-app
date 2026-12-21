import { test, expect } from '@playwright/test';
import { installFakeHost, openApp } from './fixtures/tiktools-host.ts';
import { emptyState } from './fixtures/states.ts';
import { ROUTE } from '../shared/index.ts';

test('catalog keeps tabs together and preserves search while resizing', async ({ page }) => {
  await installFakeHost(page, emptyState(), { locale: 'es' });
  await openApp(page, ROUTE.plugins);
  const catalog = page.locator('.plugin-catalog');
  const tabs = catalog.getByRole('tab');
  await expect(tabs).toHaveCount(4);
  const search = catalog.locator('input[type="search"]');
  await search.fill('audio');
  for (const width of [1440, 1050, 782, 706, 550, 397, 320, 1440]) {
    await page.setViewportSize({ width, height: 740 });
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const extraHeight = await catalog.locator('.base-tabs__list').evaluate(list => list.scrollHeight - list.clientHeight);
    expect(extraHeight, 'tab strip at ' + width).toBe(0);
    const tops = await tabs.evaluateAll(items => items.map(item => item.getBoundingClientRect().top));
    expect(new Set(tops).size).toBe(1);
    for (const group of ['.base-tabs__list', '.plugin-catalog__bar']) {
      const overflow = await catalog.locator(group).evaluate(element => element.scrollWidth - element.clientWidth);
      expect(overflow, group + ' at ' + width).toBeLessThanOrEqual(1);
    }
    if (width === 1440) await expect(catalog).toHaveAttribute('data-layout', 'full');
    if (width === 397) await expect(catalog).toHaveAttribute('data-layout', 'stacked');
    await expect(search).toBeFocused();
    await expect(search).toHaveValue('audio');
  }
});
