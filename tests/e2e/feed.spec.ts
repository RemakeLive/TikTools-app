import { testMessage } from '../../src/web/shared/i18n/test-message.ts';

const t = (key: string, params?: Record<string, string | number>): string => testMessage('en', key, params);
import { expect, test } from '@playwright/test';
import type { AppTab } from '../../src/web/types.ts';
import { assertNoUnhandledCalls, emitPush, emitTopic, installFakeHost, openApp } from './fixtures/tiktools-host.ts';
import { emptyState } from './fixtures/states.ts';
import { SEL } from './support/selectors.ts';
import { TOPIC, LIMIT } from '../shared/index.ts';

declare global {
  interface Window {
    /** Counts `Intl.DateTimeFormat#format` calls; installed by the first test's init script. */
    feedFormatCalls: number;
  }
}

test('feed appends only format new cards and still update locale, search, and clear', async ({ page }) => {
  const capture = await installFakeHost(page, emptyState());
  await test.step('install a counter on date formatting and open the empty feed', async () => {
    await page.addInitScript(() => {
      window.feedFormatCalls = 0;
      const descriptor = Object.getOwnPropertyDescriptor(Intl.DateTimeFormat.prototype, 'format');
      const getFormat = descriptor?.get;
      if (!descriptor || !getFormat) throw new Error('Intl.DateTimeFormat.prototype.format has no getter to spy on');
      Object.defineProperty(Intl.DateTimeFormat.prototype, 'format', {
        ...descriptor,
        get() {
          const format: (date?: number | Date) => string = getFormat.call(this);
          return (date?: number | Date) => {
            window.feedFormatCalls += 1;
            return format(date);
          };
        },
      });
    });
    await openApp(page);
    await expect(page.getByText(t('feed.empty'), { exact: false })).toBeVisible();
  });
  await test.step('append a card and check that only the new card is formatted', async () => {
    const emitChat = (index: number) => emitTopic(page, TOPIC.liveUiEvent, {
      event: { kind: 'chat', author: 'alice', text: `feed message ${index}`, msgId: `feed-${index}` },
    });
    await emitChat(1);
    await expect(page.locator(SEL.eventCard)).toHaveCount(1);
    await page.evaluate(() => { window.feedFormatCalls = 0; });
    await emitChat(2);
    await expect(page.locator(SEL.eventCard)).toHaveCount(2);
    expect(await page.evaluate(() => window.feedFormatCalls)).toBe(1);
  });

  await test.step('switch the language to Spanish and check the format count', async () => {
    // The native shell menu switches the language by pushing its action.
    await emitPush(page, { type: 'shell-menu-action', id: 'locale:es' });
    await expect(page.locator('html')).toHaveAttribute('lang', 'es');
    await expect.poll(() => page.evaluate(() => window.feedFormatCalls)).toBe(3);
  });
  await test.step('search for one message, then clear the search', async () => {
    await page.locator(SEL.feedSearch).fill('message 2');
    await expect(page.locator(SEL.eventCard)).toHaveCount(1);
    await expect(page.locator(SEL.eventCard)).toContainText('feed message 2');
    await page.locator(SEL.feedSearch).fill('');
    await expect(page.locator(SEL.eventCard)).toHaveCount(2);
  });
  await test.step('clear the feed and confirm nothing is left unhandled', async () => {
    await page.getByRole('button', { name: /Limpiar/ }).click();
    await expect(page.locator(SEL.eventCard)).toHaveCount(0);
    await assertNoUnhandledCalls(page);
    capture.assertClean();
  });
});

test('events keep arriving while another tab is open and are waiting on return', async ({ page }) => {
  // Visibility gating is retired: streams stay active so no chat history is skipped.
  const capture = await installFakeHost(page, emptyState());
  await openApp(page);
  await emitTopic(page, TOPIC.liveUiEvent, { event: { kind: 'chat', author: 'alice', text: 'before', msgId: 'before' } });
  await expect(page.locator(SEL.eventCard)).toHaveCount(1);
  const setTab = (tab: AppTab) => page.evaluate((target) => {
    window.__tiktools_benchmark_controls__.setTab(target);
  }, tab);
  await setTab('settings');
  await expect(page.locator(SEL.feedStream)).toHaveCount(0);
  for (let index = 0; index < 5; index += 1) {
    await emitTopic(page, TOPIC.liveUiEvent, { event: { kind: 'chat', author: 'alice', text: `hidden ${index}`, msgId: `hidden-${index}` } });
  }
  await setTab('feed');
  await expect(page.locator(SEL.eventCard)).toHaveCount(6);
  await expect(page.locator(SEL.eventCard).last()).toContainText('hidden 4');
  await assertNoUnhandledCalls(page);
  capture.assertClean();
});

test('image-disabled diagnostic mode removes avatar and gift image requests', async ({ page }) => {
  const capture = await installFakeHost(page, emptyState());
  await openApp(page);
  await page.evaluate(() => {
    window.__tiktools_benchmark_controls__.setImagesEnabled(false);
  });
  await emitTopic(page, TOPIC.liveUiEvent, { event: { kind: 'gift', author: 'alice', text: 'gift', msgId: 'gift-image-ab',
    avatarUrl: 'https://example.invalid/avatar.png', giftDetails: { name: 'Rose', count: 1, diamonds: 1, imageUrl: 'https://example.invalid/gift.png' } } });
  await expect(page.locator(SEL.eventCard)).toHaveCount(1);
  await expect(page.locator('.event-card img')).toHaveCount(0);
  await expect(page.locator(SEL.eventCardContent)).toHaveText('gift');
  await assertNoUnhandledCalls(page);
  capture.assertClean();
});

test('autoscroll and paused position survive feed navigation', async ({ page }) => {
  const capture = await installFakeHost(page, emptyState());
  await openApp(page);
  await page.evaluate(() => {
    const batch = Array.from({ length: 100 }, (_, index) => JSON.stringify({ method: 'event', params: { topic: 'live.ui-event',
      data: { event: { kind: 'chat', author: 'alice', text: `scroll ${index}`, msgId: `scroll-${index}` } } } }));
    window.__tiktools_receive_batch__?.(batch);
  });
  await expect(page.locator(SEL.eventCard)).toHaveCount(LIMIT.feedRenderLimit);
  const bottomDistance = () => page.locator(SEL.feedStream).evaluate((node) => node.scrollHeight - node.clientHeight - node.scrollTop);
  await expect.poll(bottomDistance).toBeLessThan(2);
  await page.getByRole('button', { name: /auto-scroll/ }).click();
  await page.locator(SEL.feedStream).evaluate((node) => { node.scrollTop = 100; });
  await emitTopic(page, TOPIC.liveUiEvent, { event: { kind: 'chat', author: 'alice', text: 'paused', msgId: 'paused-scroll' } });
  await expect(page.locator(SEL.eventCard)).toHaveCount(LIMIT.feedRenderLimit); // the per-type window evicts the oldest card
  // Evicting the oldest card above the reader moves the offset by its height so the visible rows stay put.
  const anchored = await page.locator(SEL.feedStream).evaluate((node) => node.scrollTop);
  expect(anchored).toBeGreaterThan(0);
  expect(anchored).toBeLessThan(100);
  await page.evaluate(() => window.__tiktools_benchmark_controls__.setTab('settings'));
  await expect(page.locator(SEL.feedStream)).toHaveCount(0);
  await page.evaluate(() => window.__tiktools_benchmark_controls__.setTab('feed'));
  await expect.poll(() => page.locator(SEL.feedStream).evaluate((node) => node.scrollTop)).toBe(anchored);
  await page.getByRole('button', { name: /auto-scroll/ }).click();
  await expect.poll(bottomDistance).toBeLessThan(2);
  await assertNoUnhandledCalls(page);
  capture.assertClean();
});

test('a flood of one event type keeps the newest 100 and search stays within them', async ({ page }) => {
  // Retention is per event type: the live buffer keeps the newest `limit` rows of each category.
  const capture = await installFakeHost(page, emptyState());
  await openApp(page);
  await page.getByRole('button', { name: t('feed.stage.switchToList') }).click();
  await page.evaluate(() => {
    window.__tiktools_receive_batch__?.(Array.from({ length: 300 }, (_, index) => JSON.stringify({ method: 'event', params: { topic: 'live.ui-event',
      data: { event: { kind: 'chat', author: 'alice', text: `buffer ${index}`, msgId: `buffer-${index}` } } } })));
  });
  await expect(page.locator(SEL.eventRow)).toHaveCount(LIMIT.feedRenderLimit);
  await expect(page.locator('.live-feed__count')).toHaveText(t('feed.count', { count: 100 }));
  await expect(page.locator(SEL.eventRow).last()).toContainText('buffer 299');
  await page.locator(SEL.feedSearch).fill('buffer 299');
  await expect(page.locator(SEL.eventRow)).toHaveCount(1);
  await page.locator(SEL.feedSearch).fill('buffer 0');
  await expect(page.locator(SEL.eventRow)).toHaveCount(0);
  await page.locator(SEL.feedSearch).fill('');
  await expect(page.locator(SEL.eventRow)).toHaveCount(LIMIT.feedRenderLimit);
  await assertNoUnhandledCalls(page);
  capture.assertClean();
});

test('feed keeps pause beside search and preserves input across header layouts', async ({ page }) => {
  await installFakeHost(page, emptyState(), { locale: 'es' });
  await openApp(page);
  const header = page.locator('.feed-header');
  const search = page.locator(SEL.feedSearch);
  await search.fill('alice');
  for (const width of [1440, 1137, 900, 706, 550, 400, 320, 1440]) {
    await page.setViewportSize({ width, height: 755 });
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const row = header.locator('.base-panel__header');
    const extraWidth = await row.evaluate(el => el.scrollWidth - el.clientWidth);
    expect(extraWidth, 'feed at ' + width).toBe(0);
    const controls = await header.locator('.live-feed__controls').boundingBox();
    const field = await search.boundingBox();
    if (!controls || !field) throw new Error('Missing feed controls');
    if (width >= 700) {
      expect(Math.abs(controls.y + controls.height / 2 - field.y - field.height / 2)).toBeLessThan(3);
    } else {
      expect(field.y).toBeGreaterThanOrEqual(controls.y + controls.height);
      const searchArea = await header.locator('.live-feed__search').boundingBox();
      const rowWidth = await row.evaluate(el => el.clientWidth);
      expect(searchArea?.width ?? 0).toBeGreaterThan(rowWidth - 32);
    }
    if (width === 1440) await expect(header).toHaveAttribute('data-layout', 'full');
    if (width === 400) await expect(header.locator('[data-guide="feed-more"]')).toBeVisible();
    await expect(search).toBeFocused();
    await expect(search).toHaveValue('alice');
  }
});

test('changing feed density preserves the reader, filter and selection during a mixed burst', async ({ page }) => {
  const capture = await installFakeHost(page, emptyState());
  await openApp(page);
  await page.locator(SEL.feedSearch).fill('alice');
  await page.getByRole('button', { name: /auto-scroll/ }).click();
  await page.evaluate(() => {
    const messages = Array.from({ length: 80 }, (_, i) => JSON.stringify({
      method: 'event',
      params: {
        topic: 'live.ui-event',
        data: { event: {
          kind: i % 3 ? 'chat' : 'gift',
          author: i % 5 ? 'alice' : 'bob',
          text: 'long-message-'.repeat(12) + i,
          msgId: 'mixed-' + i,
        } },
      },
    }));
    window.__tiktools_receive_batch__?.(messages);
  });
  const rows = page.locator(SEL.eventCard);
  await expect(rows).toHaveCount(64);
  await rows.nth(12).locator(SEL.eventCardContent).click();
  const details = page.locator(SEL.eventDetails);
  await expect(details).toBeVisible();
  const selected = await details.innerText();
  const firstVisible = () => page.locator(SEL.feedStream).evaluate(container => {
    const top = container.getBoundingClientRect().top;
    const visible = Array.from(container.querySelectorAll('[data-event-id]')).find(row => row.getBoundingClientRect().bottom > top);
    return visible && { id: visible.getAttribute('data-event-id'), offset: Math.round(visible.getBoundingClientRect().top - top) };
  });
  const stream = page.locator(SEL.feedStream);
  await stream.evaluate(container => {
    const row = container.querySelectorAll('[data-event-id]')[4];
    if (!row) throw Error('Missing reference event');
    container.scrollTop += row.getBoundingClientRect().top - container.getBoundingClientRect().top + 8;
  });
  const before = await firstVisible();
  expect(before).toBeTruthy();
  await page.locator('[data-guide="feed-display"] button').click();
  await page.locator('#display-compact').click();
  await expect.poll(firstVisible).toEqual(before);

  // Leave only the bottom edge of a multi-line event visible. Its old
  // offset will no longer fit after switching to one line.
  await stream.evaluate(container => {
    const row = container.querySelectorAll('[data-event-id]')[4];
    if (!row) throw Error('Missing reference event');
    container.scrollTop += row.getBoundingClientRect().bottom - container.getBoundingClientRect().top - 2;
  });
  expect((await firstVisible())?.id).toBe(before?.id);
  await page.locator('#display-inline').click();
  await expect.poll(firstVisible).toEqual({ id: before?.id, offset: 0 });
  await page.keyboard.press('Escape');
  await expect(page.locator(SEL.feedSearch)).toHaveValue('alice');
  expect(await details.innerText()).toBe(selected);
  capture.assertClean();
});
