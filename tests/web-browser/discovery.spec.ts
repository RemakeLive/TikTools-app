import { expect, test } from '@playwright/test';
import { openController, openTab } from './workspace.ts';

const searchPath = '/v1/live/tiktok/search';
const streamPath = '/v1/live/tiktok';

test('searching from the hosted explorer starts the public feed only after selecting a room', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 730 });
  const calls: string[] = [];
  page.on('request', request => {
    if (request.method() === 'POST') calls.push(new URL(request.url()).pathname);
  });
  const first = page.waitForResponse(response =>
    response.url().endsWith(searchPath) && response.request().method() === 'POST');
  await openController(page);
  const search = page.getByRole('searchbox', { name: 'Search live rooms' });
  await expect(search).toBeVisible();
  await expect(page.getByText('Connect manually', { exact: true })).toHaveCount(0);
  expect((await first).request().postDataJSON()).toEqual({ keyword: '', offset: 0 });
  const row = page.getByRole('row').filter({ hasText: '@local-test' });
  await expect(row).toBeVisible();
  await openTab(page, 'Points');
  await expect(page.locator('.points-leaderboard')).toBeVisible();
  await openTab(page, 'Connections');
  await expect(row).toBeVisible();
  expect(calls.filter(path => path === searchPath)).toHaveLength(1);
  expect(calls).not.toContain(streamPath);

  const result = page.waitForResponse(response =>
    response.url().endsWith(searchPath) && response.request().method() === 'POST');
  await search.fill('@local-test');
  const response = await result;
  expect(response.status()).toBe(200);
  expect(await response.request().headerValue('cookie')).toBeNull();
  expect(response.request().postDataJSON()).toEqual({ keyword: '@local-test', offset: 0 });
  await expect(row).toBeVisible();
  expect(calls).not.toContain(streamPath);
  expect(await page.locator('html').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  const connect = row.getByRole('button', { name: 'Connect @local-test', exact: true });
  await expect(connect).toBeInViewport({ ratio: 1 });
  await connect.click();
  await expect(page.getByRole('log')).toContainText('hello');
  expect(calls.filter(path => path === streamPath)).toHaveLength(1);
});

test('hosted rooms fit on small screens and sort without another request', async ({ page }) => {
  const rooms = [
    {
      uniqueId: 'creator_with_long_handle',
      roomId: '11',
      nickname: 'Long public nickname '.repeat(5),
      title: 'LIVE'.repeat(50),
      viewers: 280,
    },
    { uniqueId: 'another_creator', roomId: '12', nickname: 'Another creator', title: 'Chat', viewers: 32 },
  ];
  let searches = 0;
  await page.route('**' + searchPath, async route => {
    searches += 1;
    await route.fulfill({ json: { rooms, nextOffset: null } });
  });
  await openController(page);
  const table = page.locator('.live-explorer__table table');
  await expect(table.locator('tbody tr').first()).toContainText('@creator_with_long_handle');
  await table.getByRole('button', { name: 'Viewers' }).click();
  await expect(table.locator('tbody tr').first()).toContainText('@another_creator');
  await page.setViewportSize({ width: 320, height: 640 });
  await expect(page.locator('.live-explorer__table')).toHaveAttribute('data-density', 'compact');
  await expect(table.getByRole('button', { name: 'Connect @another_creator' })).toBeInViewport({ ratio: 1 });
  expect(await page.locator('.live-explorer .base-table').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  expect(searches).toBe(1);
});
