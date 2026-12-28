import { expect, test } from '@playwright/test';
import { openController } from './workspace.ts';

test('searching from the hosted explorer starts the public feed only after selecting a room', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 730 });
  const searchPath = '/v1/live/tiktok/search';
  const streamPath = '/v1/live/tiktok';
  const calls: string[] = [];
  page.on('request', request => {
    if (request.method() === 'POST') calls.push(new URL(request.url()).pathname);
  });
  await openController(page);
  const search = page.getByRole('searchbox', { name: 'Search live rooms' });
  await expect(search).toBeVisible();
  await expect(page.getByText('Connect manually', { exact: true })).toHaveCount(0);
  expect(calls).not.toContain(searchPath);

  const result = page.waitForResponse(response =>
    response.url().endsWith(searchPath) && response.request().method() === 'POST');
  await search.fill('local-test');
  const response = await result;
  expect(response.status()).toBe(200);
  expect(await response.request().headerValue('cookie')).toBeNull();
  expect(response.request().postDataJSON()).toEqual({ keyword: 'local-test', offset: 0 });
  const row = page.getByRole('row').filter({ hasText: '@local-test' });
  await expect(row).toBeVisible();
  expect(calls).not.toContain(streamPath);
  expect(await page.locator('html').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await row.getByRole('button', { name: 'Connect', exact: true }).click();
  await expect(page.getByRole('log')).toContainText('hello');
  expect(calls.filter(path => path === streamPath)).toHaveLength(1);
});
