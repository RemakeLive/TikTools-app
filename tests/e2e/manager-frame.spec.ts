import { expect, test } from '@playwright/test';
import { translator } from '../../src/web/shared/i18n/test-message.ts';
import { defined, ROUTE, RPC } from '../shared/index.ts';
import { baseHostState, installFakeHost, openApp } from './fixtures/tiktools-host.ts';

const t = translator();
const managerTitle = t('manager.title');
const frameSelector = `iframe[title="${managerTitle}"]`;
const protocol = 'remakelive.manager/v1';

test('Manager rejects untrusted dismissals and restores the launcher focus from the frame', async ({ page }, testInfo) => {
  test.skip(!testInfo.config.configFile?.endsWith('playwright.manager.config.ts'), 'Uses an isolated bridge test frame.');
  const capture = await installFakeHost(page, baseHostState());
  await openApp(page, ROUTE.automations);
  const launcher = page.getByRole('button', { name: managerTitle, exact: true });
  const dialog = page.getByRole('dialog', { name: managerTitle });
  await launcher.focus();
  await launcher.press('Enter');
  await expect(dialog).toBeVisible();

  const frame = page.frameLocator(frameSelector);
  const request = frame.getByRole('button', { name: 'Request summaries' });
  await request.click();
  await expect(frame.locator('output')).toContainText(t('automations.conditionPresets.chatCommand'));
  expect(await request.evaluate(() => ({ origin: window.origin, hasIpc: Boolean(window.ipc) })))
    .toEqual({ origin: 'null', hasIpc: false });

  const previous = defined(await page.locator(frameSelector).getAttribute('src'), 'frame source');
  await page.evaluate(({ frameSelector, protocol }) => {
    const child = document.querySelector<HTMLIFrameElement>(frameSelector);
    if (!child?.contentWindow) throw new Error('Manager frame is missing');
    const nonce = new URLSearchParams(new URL(child.src).hash.slice(1)).get('nonce');
    const data = { protocol, nonce, type: 'dismiss' };
    window.dispatchEvent(new MessageEvent('message', { data, source: window, origin: 'null' }));
    window.dispatchEvent(new MessageEvent('message', {
      data, source: child.contentWindow, origin: window.location.origin,
    }));
  }, { frameSelector, protocol });
  await request.evaluate((_element, protocol) => {
    parent.postMessage({ protocol, nonce: 'invalid', type: 'dismiss' }, '*');
  }, protocol);
  await request.click();
  await expect(dialog).toBeVisible();
  await request.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(launcher).toBeFocused();

  await page.setViewportSize({ width: 360, height: 740 });
  await launcher.click();
  await expect(dialog).toBeVisible();
  const bounds = defined(await dialog.boundingBox(), 'mobile dialog bounds');
  expect(bounds.width).toBe(360);
  expect(bounds.height).toBeCloseTo(740, 0);
  await expect(page.locator(frameSelector)).not.toHaveAttribute('src', previous);
  capture.assertClean();
});

const plugin = (id: string, title: string, yanked = false) => ({
  identity: { kind: 'plugin', id },
  presentation: { title, summary: '', publisher: 'Demo', categories: [] },
  compatibility: { targets: [] },
  releaseRef: { type: 'pluginRelease', version: '1.4.2', url: 'https://example.invalid/a.zip' },
  publication: { yanked },
});

test('Manager refreshes bounded catalog summaries after reopening', async ({ page }, testInfo) => {
  test.skip(!testInfo.config.configFile?.endsWith('playwright.manager.config.ts'), 'Uses an isolated bridge test frame.');
  const capture = await installFakeHost(page, baseHostState({
    announcedMethods: [RPC.catalogItems],
    catalog: { items: [plugin('fiction.one', 'Fictional release'), plugin('fiction.yanked', 'Yanked release', true)] },
  }));
  await openApp(page, ROUTE.automations);
  const launcher = page.getByRole('button', { name: managerTitle, exact: true });
  const dialog = page.getByRole('dialog', { name: managerTitle });
  const frame = page.frameLocator(frameSelector);
  await launcher.click();
  await frame.getByLabel('Fixture domain').selectOption('plugins');
  await frame.getByRole('button', { name: 'Request summaries' }).click();
  await expect(frame.locator('output')).toHaveText('["Fictional release"]');

  await dialog.getByRole('button', { name: t('common.close'), exact: true }).last().click();
  await expect(dialog).toBeHidden();
  await page.evaluate(item => {
    if (window.__TIKTOOLS_E2E_STATE__.catalog) window.__TIKTOOLS_E2E_STATE__.catalog.items = [item];
  }, plugin('fiction.two', 'Updated release'));
  await launcher.click();
  await frame.getByLabel('Fixture domain').selectOption('plugins');
  await frame.getByRole('button', { name: 'Request summaries' }).click();
  await expect(frame.locator('output')).toHaveText('["Updated release"]');
  capture.assertClean();
});
