import { expect, test, type Request } from '@playwright/test';
import { translator } from '../../src/web/shared/i18n/test-message.ts';
import { ACTION_TYPE } from '../shared/index.ts';

const t = translator();
const title = t('manager.title');

test('the pinned Manager bundle browses the demo using only loopback services', async ({ page }, testInfo) => {
  test.skip(!testInfo.config.configFile?.endsWith('playwright.manager-package.config.ts'), 'Uses the pinned loopback package server.');
  const externalRequests: string[] = [];
  const packageRequests: Request[] = [];
  const browserErrors: string[] = [];
  const cookieName = 'manager-preview-test-cookie';
  await page.context().addCookies([{ name: cookieName, value: 'test', url: 'http://localhost:4174' }]);
  page.on('request', request => {
    const url = new URL(request.url());
    if (url.hostname === '127.0.0.1') packageRequests.push(request);
    if (url.protocol.startsWith('http') && !['localhost', '127.0.0.1'].includes(url.hostname)) {
      externalRequests.push(url.hostname);
    }
  });
  page.on('pageerror', error => browserErrors.push(error.message));

  await page.goto('/TikTools-app/demo/?scenario=automation&locale=en');
  const launch = page.getByRole('button', { name: title, exact: true });
  const dialog = page.getByRole('dialog', { name: title });
  const frame = page.frameLocator(`iframe[title="${title}"]`);
  await launch.press('Enter');
  await expect(dialog).toBeVisible();

  const actions = frame.getByRole('list', { name: 'Action templates' });
  await expect(actions).toContainText('Gift to webhook');
  await actions.getByRole('button', { name: /Gift to webhook/ }).click();
  const details = frame.getByRole('dialog', { name: 'Gift to webhook' });
  await expect(details).toBeVisible();
  await expect(details).toContainText(ACTION_TYPE.coreFetch);
  await details.getByRole('button', { name: 'Close details' }).press('Escape');
  await expect(details).toBeHidden();
  await expect(dialog).toBeVisible();
  await frame.getByRole('tab', { name: 'Conditions', exact: true }).click();
  await expect(frame.getByRole('list', { name: 'Condition templates' })).toContainText('Chat command');
  await frame.getByRole('tab', { name: 'Profiles', exact: true }).click();
  await expect(frame.getByRole('list', { name: 'Profile templates' })).toContainText('Stream notes');
  await frame.getByRole('tab', { name: 'Plugins', exact: true }).click();

  const plugins = frame.getByRole('list', { name: 'Plugin recommendations' });
  await expect(plugins).toContainText('Event Gateway & Overlays');
  await frame.getByRole('searchbox', { name: 'Search catalog' }).fill('scene');
  await expect(plugins).toContainText('Scene Alerts');
  await expect(plugins).not.toContainText('Event Gateway');
  await page.screenshot({ path: testInfo.outputPath('manager-desktop.png') });

  const search = frame.getByRole('searchbox', { name: 'Search catalog' });
  await search.evaluate(element => {
    element.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  });
  await expect(dialog).toBeVisible();
  await search.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(page.locator('iframe.manager-frame')).toHaveCount(0);
  await expect(launch).toBeFocused();
  await page.setViewportSize({ width: 360, height: 740 });
  await launch.click();
  await expect(actions).toContainText('Gift to webhook');
  expect(await frame.locator('body').evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
  expect(await frame.locator('body').evaluate(() => Boolean(window.ipc))).toBe(false);
  await page.screenshot({ path: testInfo.outputPath('manager-mobile.png') });
  expect(externalRequests).toEqual([]);
  expect(browserErrors).toEqual([]);
  expect(packageRequests.length).toBeGreaterThan(0);
  const packageHeaders = await Promise.all(packageRequests.map(request => request.allHeaders()));
  expect(packageHeaders.some(headers => headers['cookie']?.includes(cookieName))).toBe(false);
});
