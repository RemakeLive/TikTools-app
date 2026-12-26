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
  await page.getByRole('button', { name: t('feed.inspector.backToFeed') }).click();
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
  const colors = await row.evaluate(el => {
    const root = getComputedStyle(document.documentElement);
    return { background: getComputedStyle(el).backgroundColor, text: getComputedStyle(el).color, accent: root.getPropertyValue('--color-accent').trim() };
  });
  expect(colors.text).not.toBe('rgb(255, 255, 255)');
  expect(colors.background).not.toBe('rgb(124, 58, 237)');
  await expect(row.locator('.event-role-badge')).toHaveCount(2);
  capture.assertClean();
});


test('two symmetric inspector destinations and profile back preserve selected event', async ({page}) => {
  const capture = await installFakeHost(page, emptyState());
  await openApp(page);
  await emitTopic(page, TOPIC.liveUiEvent, {
    event: {kind:'gift',author:'nora',nickname:'Nora',text:'Rose',msgId:'symmetric-1',
      level:1, pointsDelta:3, giftDetails:{name:'Rose',count:3,diamonds:3}},
  });
  await page.locator(SEL.eventCard).first().locator(SEL.eventCardContent).click();
  const inspector=page.locator('.feed-inspector');
  await expect(inspector.getByRole('tab')).toHaveCount(2);
  await expect(inspector.getByRole('tab',{name:t('feed.inspector.selection')})).toHaveAttribute('aria-selected','true');
  await expect(inspector.locator('.rm-detail-metrics__cell')).toHaveCount(4);
  const widths=await inspector.getByRole('tab').evaluateAll(tabs=>tabs.map(tab=>tab.getBoundingClientRect().width));
  expect(Math.abs((widths[0]??0)-(widths[1]??0))).toBeLessThanOrEqual(1);
  await inspector.getByRole('button',{name:t('feed.inspector.profile')}).click();
  await expect(inspector.locator('.viewer-profile')).toBeVisible();
  await inspector.getByRole('tab',{name:t('feed.inspector.audience')}).click();
  await inspector.getByRole('tab',{name:t('feed.inspector.selection')}).click();
  await expect(inspector.locator('.viewer-profile')).toBeVisible();
  await inspector.getByRole('button',{name:t('feed.inspector.backToEvent')}).click();
  await expect(inspector.locator('.event-details')).toContainText('symmetric-1');
  await page.keyboard.press('Escape');
  await expect(inspector).toHaveCount(0);
  await expect(page.locator(SEL.eventCard).first().locator(SEL.eventCardContent)).toBeFocused();
  capture.assertClean();
});

test('feed settings preserve pause, selection and preferences when reopening', async ({page}) => {
  const capture=await installFakeHost(page, emptyState());
  await openApp(page);
  await emitTopic(page,TOPIC.liveUiEvent,{event:{kind:'chat',author:'nora',text:'hello',msgId:'settings-1'}});
  await page.locator(SEL.eventCard).first().locator(SEL.eventCardContent).click();
  await page.getByRole('button',{name:t('feed.pause')}).click();
  const gear=page.getByRole('button',{name:t('feed.presentation.title')});
  await gear.click();
  await expect(page.getByRole('switch',{name:t('feed.presentation.inline')})).toBeVisible();
  await page.getByRole('switch',{name:t('feed.presentation.inline')}).check();
  await expect(page.locator(SEL.eventCard).first()).toHaveClass(/rm-event-card--inline/);
  await page.keyboard.press('Escape');
  await expect(gear).toBeFocused();
  await expect(page.locator('.event-details')).toContainText('settings-1');
  await expect(page.getByRole('button',{name:t('feed.resume')})).toBeVisible();
  await gear.click();
  await expect(page.getByRole('switch',{name:t('feed.presentation.inline')})).toBeChecked();
  capture.assertClean();
});

test('mobile feed settings stay inside the viewport and restore focus', async ({page}) => {
  await page.setViewportSize({width:390,height:844});
  const capture = await installFakeHost(page, emptyState());
  await openApp(page);
  await emitTopic(page, TOPIC.liveUiEvent, {event:{kind:'chat',author:'alice',text:'hello',msgId:'mobile-1'}});
  // The mobile inspector is a sheet; close it before changing the feed.
  const inspector = page.locator('.feed-inspector');
  if (await inspector.isVisible()) await inspector.getByRole('button',{name:t('feed.inspector.hide')}).click();
  const gear=page.getByRole('button',{name:t('feed.presentation.title')});
  await gear.click();
  const settings=page.locator('.rm-popover__panel--settings');
  await expect(settings).toBeVisible();
  const bounds=await settings.boundingBox();
  expect(bounds).not.toBeNull();
  expect(bounds!.x).toBeGreaterThanOrEqual(0);
  expect(bounds!.x+bounds!.width).toBeLessThanOrEqual(390);
  expect(bounds!.y+bounds!.height).toBeLessThanOrEqual(844);
  await page.getByRole('switch',{name:t('feed.presentation.icons')}).uncheck();
  await page.keyboard.press('Escape');
  await expect(gear).toBeFocused();
  capture.assertClean();
});
