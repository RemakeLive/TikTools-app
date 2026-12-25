import { translator } from '../../src/web/shared/i18n/test-message.ts';
import { expect, test, type Page } from '@playwright/test';

import { installFakeHost, openApp, waitForFrontend } from './fixtures/tiktools-host.ts';
import { RANKINGS_HOST } from './fixtures/rankings-host.ts';
import { emptyState } from './fixtures/states.ts';
import { EVENT_KIND, ROUTE, RPC } from '../shared/index.ts';

const t = translator();

type Store = {
  calls: Array<{
    method: string;
    params: Record<string, unknown>;
  }>;
};

declare global {
  interface Window {
    /** The in-page ranking store installed by `RANKINGS_HOST`. */
    __RANKINGS_E2E__: Store;
    /** Rankings a test seeds before the app lists them. */
    __RANKINGS_SEED__: unknown[];
  }
}

/** BaseComboBox is a listbox, not a native select: open it through its label and pick the option by name. */
interface ComboField {
  name: string;
  exact?: boolean;
}

async function choose(page: Page, field: ComboField, option: string) {
  await page.getByRole('combobox', field).click();
  await page.getByRole('option', { name: option, exact: true }).click();
}

const calls = (page: Page, method: string) =>
  page.evaluate(
    (name) =>
      window.__RANKINGS_E2E__.calls
        .filter((call) => call.method === name)
        .map((call) => call.params),
    method,
  );

test.beforeEach(async ({ page }) => {
  const state = emptyState();
  state.liveStatus = { connected: true, uniqueId: 'creator', roomId: 'room', connectionId: 'c', native: true };
  await installFakeHost(page, state);
  await page.addInitScript(RANKINGS_HOST);
  await openApp(page, ROUTE.rankings);
});

test('creates a gift ranking prefilled from the live room', async ({ page }) => {
  await page.getByRole('button', { name: t('rankingsPage.list.new') }).click();
  await expect(page.getByLabel(t('rankingsPage.form.creator'))).toHaveValue('creator');
  await page.getByLabel(t('rankingsPage.form.id')).fill('top-gifts');
  await page.getByRole('button', { name: `+ ${t('rankingsPage.metrics.giftDiamonds')}` }).click();
  await page.getByRole('radio', { name: t('rankingsPage.windowNames.daily') }).click();
  await page.getByRole('button', { name: t('rankingsPage.form.create') }).click();

  await expect(page.getByText(t('rankingsPage.form.created'))).toBeVisible();
  // Restoring the live room also provisions the feed's own session rankings.
  const created = (await calls(page, RPC.rankingsCreate)).filter(({ id }) => id === 'top-gifts');
  expect(created).toHaveLength(1);
  expect(created[0]).toMatchObject({
    id: 'top-gifts',
    creatorId: 'creator',
    roomId: 'room',
    window: { type: 'daily' },
    sources: [{ source: EVENT_KIND.liveGift, metric: 'gift.diamonds' }],
  });
  await expect(page.getByText('Ana — 30')).toBeVisible();
});

test('creates a leaderboard challenge without options', async ({ page }) => {
  await page.addInitScript((giftSource) => {
    window.__RANKINGS_SEED__ = [{
      schemaVersion: 1, id: 'top-gifts', creatorId: 'creator', roomId: 'room', groupBy: 'user', window: { type: 'session' },
      sources: [{ source: giftSource, metric: 'gift.diamonds', weight: 1, enabled: true }], limit: 10, capacity: 100000,
    }];
  }, EVENT_KIND.liveGift);
  await page.reload();
  await waitForFrontend(page);
  await page.getByRole('tab', { name: t('rankingsPage.tabs.competitions') }).click();
  await page.getByRole('button', { name: t('competitionsPanel.list.new') }).click();
  await choose(page, { name: t('competitionsPanel.form.type') }, t('competitionsPanel.types.leaderboard_challenge.name'));
  await page.getByLabel(t('competitionsPanel.form.name')).fill('Top gifter');
  await page.getByLabel(t('competitionsPanel.form.id')).fill('challenge');
  await choose(page, { name: t('competitionsPanel.form.ranking'), exact: true }, 'top-gifts');
  await page.getByLabel(t('competitionsPanel.form.targetScore')).fill('500');
  await expect(page.getByText(t('competitionsPanel.form.step4'), { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: t('competitionsPanel.form.create') }).click();

  await expect(page.getByText(t('competitionsPanel.form.created'))).toBeVisible();
  const [created] = await calls(page, RPC.competitionsCreate);
  expect(created).toMatchObject({
    id: 'challenge',
    kind: 'leaderboard_challenge',
    rankingId: 'top-gifts',
    options: [],
    targetScore: 500,
    selectionMode: 'highest_score',
  });
});
