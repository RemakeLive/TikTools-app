import { testMessage } from '../../src/web/shared/i18n/test-message.ts';

const t = (key: string, params?: Record<string, string | number>): string => testMessage('en', key, params);
import { expect, test } from '@playwright/test';

import { assertNoUnhandledCalls, installFakeHost, openApp, readHostState } from './fixtures/tiktools-host.ts';
import { ttsPageState } from './fixtures/states.ts';

// The keyboard pop-out case lives in plugin-webview.spec.ts (same boot as
// the click case) and the option-error status case in plugin-pages.spec.ts.
test('navigation exposes named buttons and the active tab marker', async ({ page }) => {
  const consoleCapture = await installFakeHost(page, ttsPageState());
  await openApp(page);

  const nav = page.getByRole('navigation', { name: t('navigation.label') });
  await expect(nav).toBeVisible();
  const buttons = nav.getByRole('link');
  expect(await buttons.count()).toBeGreaterThanOrEqual(7);
  for (const name of [
    t('navigation.feed'),
    t('navigation.points'),
    t('navigation.connections'),
    t('navigation.plugins'),
    'Text to Speech',
  ]) {
    await expect(nav.getByRole('link', { name })).toBeVisible();
  }
  await expect(nav.getByRole('link', { name: t('navigation.feed') })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await expect(page.getByText(t('feed.empty'), { exact: false })).toBeVisible();

  const state = await readHostState(page);
  expect(state.frontendReady).toBe(true);
  await assertNoUnhandledCalls(page);
  consoleCapture.assertClean();
});
