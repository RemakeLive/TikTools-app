import { expect, type Page } from '@playwright/test';

/** The single platform uses the form title and one management action. Server details stay below both. */
export async function checkSinglePlatformLayout(page: Page) {
  const header = page.locator('.connections-page__platforms');
  await expect(page.locator('.connections-page__live .base-panel__title')).toBeVisible();
  await expect(header.getByRole('navigation')).toHaveCount(0);
  await expect(header.getByRole('button')).toBeEnabled();
  const panels = ['platforms', 'live', 'explorer', 'servers'];
  const [top, form, directory, servers] = await Promise.all(
    panels.map(name => page.locator('.connections-page__' + name).boundingBox()),
  );
  if (!top || !form || !directory || !servers) throw Error('Incomplete connections layout');
  expect(top.y).toBeGreaterThan(form.y);
  expect(top.y + top.height).toBeLessThanOrEqual(form.y + form.height);
  expect(form.y).toBe(directory.y);
  expect(form.width).toBeCloseTo(directory.width, 0);
  expect(form.x + form.width).toBeLessThan(directory.x);
  expect(top.x + top.width).toBeLessThan(directory.x);
  expect(Math.max(form.y + form.height, directory.y + directory.height)).toBeLessThan(servers.y);
  expect(await page.locator('.connections-page').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
}
