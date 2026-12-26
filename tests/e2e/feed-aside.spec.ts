import { translator } from '../../src/web/shared/i18n/test-message.ts';
import { expect, test } from '@playwright/test';

import { assertNoUnhandledCalls, emitTopic, installFakeHost, openApp } from './fixtures/tiktools-host.ts';
import { emptyState } from './fixtures/states.ts';
import { SEL } from './support/selectors.ts';
import { TOPIC } from '../shared/index.ts';

const t = translator();

for (const theme of ['dark', 'light'] as const) {
  test(`feed rows and details preserve data and keyboard focus in ${theme} mode`, async ({ page }) => {
    const capture = await installFakeHost(page, emptyState());
    await page.addInitScript(mode => localStorage.setItem('tiktok-live-theme', mode), theme);
    await openApp(page);
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme);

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
    // Time remains accessible when visually hidden until focus.
    await expect(row).toHaveCSS('border-left-width', '0px');
    await expect(row.locator('.event-card__time')).toBeVisible();

    await row.locator(SEL.eventCardContent).click();
    await expect(page.locator(SEL.eventDetails)).toBeVisible();
    await expect(page.locator(SEL.eventDetails)).toContainText('Level');
    await expect(page.locator(SEL.eventDetails)).toContainText(t('feed.details.points'));
    await expect(page.locator(SEL.eventDetails)).toContainText('Rose');

    await expect(page.locator('.feed-inspector').getByRole('tab')).toHaveCount(2);
    const metrics = page.locator('.rm-detail-metrics__cell');
    await expect(metrics).toHaveCount(4);
    const boxes = await metrics.evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect()));
    expect(new Set(boxes.map(box => box.width)).size).toBe(1);
    expect(new Set(boxes.map(box => box.height)).size).toBe(1);
    expect(new Set(boxes.map(box => box.x)).size).toBe(2);
    await expect(page.locator(SEL.eventDetails)).toContainText('sent a gift');
    const profile = page.locator('[data-guide="feed-inspector-open-profile"]');
    await profile.click();
    await page.getByRole('tab', {name:t('settingsLayout.workspace.audience')}).click();
    await page.getByRole('tab', {name:t('settingsLayout.workspace.selection')}).click();
    await expect(page.locator('.viewer-profile')).toBeVisible();
    await page.getByRole('button', { name: t('feed.inspector.backToEvent') }).click();
    await expect(profile).toBeFocused();

    // Escape closes the panel and returns focus to the row's control.
    await page.keyboard.press('Escape');
    await expect(page.locator(SEL.eventDetails)).toHaveCount(0);
    await expect(row.locator(SEL.eventCardContent)).toBeFocused();

    await assertNoUnhandledCalls(page);
    capture.assertClean();
  });
}

test('the avatar opens the user profile in the same panel', async ({ page }) => {
  const capture = await installFakeHost(page, emptyState());
  await openApp(page);

  await emitTopic(page, TOPIC.liveUiEvent, {
    event: { kind: 'chat', author: 'alice', nickname: 'Alice', text: 'hola', msgId: 'aside-chat-1' },
  });

  await page.locator(SEL.eventCard).first().locator('.event-card__author').click();
  await expect(page.locator('.feed-inspector .viewer-profile')).toBeVisible();
  await expect(page.locator('.feed-inspector')).toContainText('@alice');
  await page.getByRole('button', {name:t('feed.inspector.backToFeed')}).click();
  await expect(page.locator('.feed-inspector')).toHaveCount(0);
  await expect(page.locator(SEL.eventCard).first().locator('.event-card__author')).toBeFocused();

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
  const ink = await page.locator('body').evaluate(node => getComputedStyle(node).color);
  await expect(row).toHaveCSS('color', ink);
  await expect(row).not.toHaveCSS('background-color', 'rgb(124, 58, 237)');
  await expect(row.locator('.event-row__text')).toHaveCSS('color', ink);
  await expect(row.locator('.event-row__time')).toHaveCSS('color', ink);
  await expect(row.locator('.event-role-badge')).toHaveCount(2);
  await expect(row.locator('.feed-event-icon')).toBeHidden();
  await expect(row.locator('.event-role-badge--moderator')).toHaveAttribute('title', t('feed.roles.moderator'));
  await expect(row.locator('.event-role-badge--subscriber')).toHaveAttribute('title', t('feed.roles.subscriber'));
  for (const badge of await row.locator('.event-role-badge').all()) {
    await expect(badge.locator('svg')).toBeVisible();
    await expect(badge).toHaveText('');
    await badge.hover();
    await expect(badge).toHaveAccessibleName(await badge.getAttribute('title') ?? '');
    await expect(badge).not.toHaveCSS('color', 'rgb(255, 255, 255)');
    await expect(badge).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  }
  capture.assertClean();
});

test('feed display survives reload and its Escape keeps the inspector open', async ({ page }) => {
  const capture = await installFakeHost(page, emptyState());
  await openApp(page);
  const trigger = page.locator('[data-guide="feed-display"] button');
  await trigger.click();
  const inline = page.locator('#display-inline');
  await expect(inline).toBeFocused();
  await page.keyboard.press('Space');
  await expect(page.locator('#display-icons')).not.toBeChecked();
  await page.locator('#display-icons').click();
  await page.locator('#display-left').click();
  await page.locator('#display-width').press('ArrowRight');
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
  await expect(page.locator('.feed-inspector')).toBeVisible();
  await page.reload();
  await expect(page.locator('.feed-page--left .feed-inline.feed-icons')).toBeVisible();
  await expect(page.locator('.feed-page__inspector')).toHaveCSS('width', '350px');
  await page.setViewportSize({ width: 360, height: 640 });
  await page.getByRole('button', { name: t('feed.moreActions') }).click();
  await trigger.click();
  await expect(inline).toBeVisible();
  await expect(page.locator('#display-left')).toBeHidden();
  expect(await page.locator('.feed-display').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  capture.assertClean();
});

test('the phone opens the selected event in its own pane and restores focus to the message', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 340 });
  const capture = await installFakeHost(page, emptyState());
  await openApp(page);
  await expect(page.locator('.feed-inspector')).toHaveCount(0);
  await emitTopic(page, TOPIC.liveUiEvent, {
    event: { kind: 'chat', author: 'alice', nickname: 'Alice', text: 'hello', msgId: 'mobile-inspector' },
  });
  const row = page.locator(SEL.eventCard).first();
  const message = row.getByRole('button', { name: 'hello' });
  await row.getByRole('button', { name: 'Alice' }).focus();
  await message.evaluate(element => { if (element instanceof HTMLElement) element.click(); });
  await expect(page.getByRole('tab', { name: t('settingsLayout.workspace.selection') })).toBeFocused();
  const feed = page.locator('.feed-page__stream');
  await expect(feed).toHaveAttribute('inert', '');
  await expect(feed).toHaveCSS('visibility', 'hidden');

  const profile = page.locator('[data-guide="feed-inspector-open-profile"]');
  await profile.press('Enter');
  await expect(page.getByRole('button', { name: t('feed.inspector.backToEvent') })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(feed).not.toHaveAttribute('inert');
  await expect(message).toBeFocused();
  capture.assertClean();
});
