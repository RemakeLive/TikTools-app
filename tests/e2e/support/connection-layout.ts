import { expect, type Page } from '@playwright/test';

/** The single platform spans the form and directory. Server details stay below both. */
export async function checkSinglePlatformLayout(page: Page) {
  const header = page.locator('.connections-page__platforms');
  await expect(header.locator('strong')).toBeVisible();
  await expect(header.getByRole('navigation')).toHaveCount(0);
  await expect(header.getByRole('button')).toBeEnabled();
  const panels = ['platforms', 'live', 'explorer', 'servers'];
  const [top, form, directory, servers] = await Promise.all(
    panels.map(name => page.locator('.connections-page__' + name).boundingBox()),
  );
  if (!top || !form || !directory || !servers) throw Error('Incomplete connections layout');
  expect(top.x).toBe(form.x);
  expect(top.y + top.height).toBeLessThan(form.y);
  expect(form.y).toBe(directory.y);
  expect(form.width).toBeCloseTo(directory.width, 0);
  expect(form.x + form.width).toBeLessThan(directory.x);
  expect(directory.x + directory.width).toBeCloseTo(top.x + top.width, 0);
  expect(Math.max(form.y + form.height, directory.y + directory.height)).toBeLessThan(servers.y);
  expect(await page.locator('.connections-page').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
}
