import { expect, test } from '@playwright/test';
import { baseHostState, installFakeHost, openApp } from '../e2e/fixtures/tiktools-host.ts';
import { defined } from '../shared/index.ts';
import manifest from './web-api-lab/plugin.json' with { type: 'json' };

const pluginId = manifest.id;
const { title } = defined(manifest.ui.pages.find(page => page.id === 'lab'), 'lab page');

test('runs real browser APIs in the application-bundled integrated view', async ({ page }) => {
  const state = baseHostState();
  state.automationSnapshot.pluginUis = [{ ...manifest.ui, pluginId, renderMode: 'integrated' }];
  await installFakeHost(page, state);
  await page.addInitScript(() => { window.__TIKTOOLS_LOCAL_TRUSTED_LAB__ = true; });
  await openApp(page, '/feed');
  await page.getByRole('link', { name: title.default }).click();
  const lab = page.getByRole('region', { name: 'Integrated Web API Lab', exact: true });
  await expect(lab).toBeVisible();
  await expect(page.getByRole('region', { name: 'Plugin rendering' })).toContainText('sample bundled with the app');
  await expect(page.locator('iframe.plugin-frame')).toHaveCount(0);
  await page.getByRole('textbox', { name: 'Profile name' }).fill('Native DOM');
  await page.getByRole('slider', { name: 'Intensity' }).focus();
  await page.keyboard.press('End');
  await page.getByRole('button', { name: 'Preview profile' }).click();
  await expect(lab.getByText('Native DOM · 100% · 1')).toBeVisible();
  await page.getByRole('button', { name: 'Check browser APIs' }).click();
  const report = page.getByTestId('native-api-report');
  for (const api of ['DOMParser', 'URL', 'TextEncoder', 'Canvas', 'FormData', 'CustomEvent', 'AbortController', 'Promise', 'Timer', 'Animation frame']) {
    await expect(report).toContainText(api + ': OK');
  }
  await page.getByRole('link', { name: 'Live feed' }).click();
  await expect(lab).toHaveCount(0);
});
