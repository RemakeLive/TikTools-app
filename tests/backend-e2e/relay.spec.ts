import { expect, test } from '@playwright/test';
import { demoTestId } from '../../src/web/demo/test-ids.ts';

test('switches between a fictional tutorial and local relay mode without invalid navigation', async ({ page }) => {
  await page.goto('/remakelive-studio/demo/?locale=en&live=1&scenario=connection#/connections');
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

test('the local relay opens a room through HTTP and a WebSocket and disconnects cleanly', async ({ page }) => {
  const origin = process.env.TIKTOOLS_DEMO_RELAY_ORIGIN;
  if (!origin) throw Error('Missing relay fixture');
  await page.goto('/remakelive-studio/demo/?locale=en&live=1&scenario=connection#/connections');
  const ticket = page.waitForResponse(origin + '/v1/connect');
  const snapshot = page.waitForResponse(origin + '/v1/snapshot');
  const socket = page.waitForEvent('websocket', ws => new URL(ws.url()).pathname === '/v1/live');
  await page.locator('#live-handle').fill('sample_creator');
  await page.getByRole('button', { name: 'Connect', exact: true }).click();
  expect((await ticket).status()).toBe(200);
  expect((await snapshot).status()).toBe(200);
  const live = await socket;
  expect(new URL(live.url()).origin).toBe(origin.replace('http:', 'ws:'));
  await expect(page.getByText('Live', { exact: true }).first()).toBeVisible();
  const closed = live.waitForEvent('close');
  await page.getByRole('button', { name: 'Disconnect', exact: true }).click();
  await closed;
  await expect(page.getByText('Offline', { exact: true }).first()).toBeVisible();
});
