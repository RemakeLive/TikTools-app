import { translator } from '../../src/web/shared/i18n/test-message.ts';
import { expect, test } from '@playwright/test';

import { assertNoUnhandledCalls, emitTopic, installFakeHost, openApp } from './fixtures/tiktools-host.ts';
import { emptyState } from './fixtures/states.ts';
import { SEL } from './support/selectors.ts';
import { TOPIC } from '../shared/index.ts';

const t = translator();

test('feed rows stay badge-free and open details in the shared panel', async ({ page }) => {
  const capture = await installFakeHost(page, emptyState());
  await openApp(page);

  await emitTopic(page, TOPIC.liveUiEvent, {
    event: {
      kind: 'gift',
      author: 'flor',
      nickname: 'Flor',
      text: 'sent a gift',
      msgId: 'aside-gift-1',
      level: 12,
      pointsDelta: 1.5,
      giftDetails: { name: 'Rose', count: 1, diamonds: 1 },
    },
  });

  const row = page.locator(SEL.eventCard).first();
  await expect(row).toBeVisible();
  // Level and points are details, not row decoration.
  await expect(row.locator('.tt-badge-level')).toHaveCount(0);
  await expect(row.locator('.tt-points-badge')).toHaveCount(0);
  // The timestamp is always visible, even when points were earned.
  await expect(row.locator('.event-card__time')).toBeVisible();

  await row.locator(SEL.eventCardContent).click();
  await expect(page.locator(SEL.eventDetails)).toBeVisible();
  await expect(page.locator(SEL.eventDetails)).toContainText('Level');
  await expect(page.locator(SEL.eventDetails)).toContainText(t('feed.details.points'));
  await expect(page.locator(SEL.eventDetails)).toContainText('Rose');

  // Escape closes the panel and returns focus to the row's control.
  await page.keyboard.press('Escape');
  await expect(page.locator(SEL.eventDetails)).toHaveCount(0);

  await assertNoUnhandledCalls(page);
  capture.assertClean();
});

test('the avatar opens the user profile in the same panel', async ({ page }) => {
  const capture = await installFakeHost(page, emptyState());
  await openApp(page);

  await emitTopic(page, TOPIC.liveUiEvent, {
    event: { kind: 'chat', author: 'alice', nickname: 'Alice', text: 'hola', msgId: 'aside-chat-1' },
  });

  await page.locator(SEL.eventCard).first().locator('.event-card__author').click();
  await expect(page.locator('.feed-inspector .viewer-profile')).toBeVisible();
  await expect(page.locator('.feed-inspector')).toContainText('@alice');

  await assertNoUnhandledCalls(page);
  capture.assertClean();
});


test('an accented light theme keeps selected compact feed events readable', async ({ page }) => {
  const capture = await installFakeHost(page, emptyState());
  await page.addInitScript(() => localStorage.setItem('tiktools-appearance-v1', JSON.stringify({ preset: 'light', accent: '#7c3aed' })));
  await openApp(page);
  await page.getByRole('button', { name: t('feed.stage.switchToList') }).click();
  await emitTopic(page, TOPIC.liveUiEvent, {
    event: { kind: 'social', author: 'alice', nickname: 'Alice', text: 'Followed', msgId: 'aside-accent-1', isModerator: true, isSubscriber: true },
  });
  const row = page.locator(SEL.eventRow).first();
  await row.locator('.event-row__content').click();
  await expect(row).toHaveClass(/event-row--selected/);
  await expect(row).toHaveCSS('color', 'rgb(255, 255, 255)');
  await expect(row.locator('.event-row__text')).toHaveCSS('color', 'rgb(255, 255, 255)');
  await expect(row.locator('.event-row__time')).toHaveCSS('color', 'rgb(255, 255, 255)');
  await expect(row.locator('.event-role-badge')).toHaveCount(2);
  for (const badge of await row.locator('.event-role-badge').all()) {
    await expect(badge).toHaveCSS('color', 'rgb(255, 255, 255)');
    await expect(badge).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  }
  capture.assertClean();
});
