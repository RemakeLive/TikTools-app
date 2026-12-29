import { expect, test } from '@playwright/test';
import { openController, openTab } from './workspace.ts';

test('Kick restores the authorized channel and reconnects only by request', async ({ page }) => {
  await page.addInitScript(() => {
    const original = window.fetch;
    const fixture = (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(input instanceof Request ? input.url : String(input), location.href);
      const json = (data: object) => Promise.resolve(Response.json(data));
      if (url.pathname === '/v1/live/kick/authorize') return json({ uniqueId: 'sample-channel' });
      if (url.pathname === '/v1/live/kick/feed') return json({ channels: [] });
      if (url.pathname !== '/v1/live/kick') return original(input, init);
      const user = { uniqueId: 'kick:12', nickname: 'Viewer' };
      const stream = new ReadableStream({
        start(controller) {
          const push = (frame: object) => controller.enqueue(new TextEncoder().encode(JSON.stringify(frame) + '\n'));
          const event = (data: object) => push({ type: 'event', event: { user, isHistory: false, ...data } });
          window.addEventListener('fixture-chat', eventData => {
            if (eventData instanceof CustomEvent) event({ type: 'chat', msgId: eventData.detail, comment: 'Hello again' });
          }, { signal: init?.signal ?? undefined });
          push({ type: 'connected', roomId: 'kick:20' });
          event({ type: 'gift', msgId: 'gift01', giftName: 'Star', giftAmount: '500', comment: 'Go team!' });
          event({ type: 'redemption', msgId: 'r1', rewardTitle: 'Wave', cost: 250, status: 'accepted', comment: 'Hello!' });
          event({ type: 'subscription', msgId: 'sub01', subscriptionKind: 'renewal', months: 3 });
          init?.signal?.addEventListener('abort', () => controller.close(), { once: true });
        },
      });
      return Promise.resolve(new Response(stream, { headers: { 'content-type': 'application/x-ndjson' } }));
    };
    Object.defineProperty(window, 'fetch', { configurable: true, writable: true, value: fixture });
  });

  await openController(page);
  const form = page.locator('.web-live');
  const channel = form.locator('#live-handle');
  await form.getByText('Kick', { exact: true }).click();
  await expect(channel).toHaveValue('sample-channel');
  const resume = form.getByText('Reconnect on reload');
  await page.setViewportSize({ width: 360, height: 760 });
  await expect(resume).toBeInViewport();
  await expect(form.getByText('Revoke Kick access')).toBeInViewport({ ratio: 1 });
  expect(await form.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await page.setViewportSize({ width: 1070, height: 820 });
  await resume.click();
  await form.getByRole('button', { name: 'Connect', exact: true }).click();
  const feed = page.getByRole('log');
  await expect(feed).toContainText('500 KICKs');
  await expect(feed).toContainText('Go team!');
  await expect(feed).toContainText('Wave · 250 channel points · Accepted');
  await expect(feed).toContainText('renewed for 3 mo.');
  await expect(page.getByText('Kick events connected')).toBeVisible();
  await test.step('render each chat without waiting for a subsequent frame and ignore replays', async () => {
    const chat = (id: string) => page.evaluate(detail => {
      window.dispatchEvent(new CustomEvent('fixture-chat', { detail }));
    }, id);
    const messages = feed.getByText('Hello again', { exact: true });
    await chat('chat-1');
    await expect(messages).toHaveCount(1);
    await chat('chat-1');
    await chat('chat-2');
    await chat('chat-3');
    await expect(messages).toHaveCount(3);
  });
  await test.step('suggest observed Kick values for the selected trigger', async () => {
    await openTab(page, 'Automations');
    await page.getByRole('tab', { name: /^Events/ }).click();
    await page.locator('[data-guide="automation-new-record"]').click();
    const editor = page.locator('.event-editor');
    const conditions = editor.locator('[data-guide="event-editor-conditions"]');
    const templates = editor.locator('.event-editor__trigger-row').getByRole('button', { name: 'Templates…' });
    await templates.click();
    const dialog = page.getByRole('dialog', { name: 'Condition templates' });
    await expect(dialog.getByRole('button', { name: 'Exact KICKs amount' })).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Gift message contains text' })).toBeVisible();
    const events = dialog.getByRole('group', { name: 'Event type' });
    await expect(events.getByRole('button')).toHaveCount(8);
    await page.setViewportSize({ width: 360, height: 760 });
    await expect(events).toBeInViewport({ ratio: 1 });
    expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    await events.getByRole('button', { name: 'Chat', exact: true }).click();
    await expect(dialog.locator('.condition-template__card')).toHaveCount(7);
    await dialog.getByRole('searchbox').fill('Kick reward');
    await expect(dialog.getByRole('button', { name: 'Specific Kick reward' })).toBeVisible();
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await page.setViewportSize({ width: 1070, height: 820 });
    const trigger = editor.locator('[data-guide="event-editor-trigger"]');
    await expect(trigger).toHaveAttribute('title', 'live.gift');
    await conditions.getByRole('button', { name: 'Add condition', exact: true }).click();
    await trigger.click();
    await page.getByRole('option', { name: 'Kick reward accepted' }).click();
    await expect(conditions.getByRole('combobox', { name: 'Field' })).toHaveValue('Reward title');
    await expect(conditions).not.toContainText('event.data.');
    await trigger.click();
    await page.getByRole('option', { name: 'Someone sends a gift' }).click();
    await templates.click();
    await events.getByRole('button', { name: 'Kick rewards', exact: true }).click();
    await expect(dialog.locator('.condition-template__card')).toHaveCount(4);
    await dialog.getByRole('button', { name: 'Specific Kick reward' }).click();
    const configure = page.getByRole('dialog', { name: /Configure Specific Kick reward/i });
    await expect(configure).toContainText('Kick reward accepted');
    await configure.getByRole('combobox').click();
    await page.getByRole('option', { name: 'Wave', exact: true }).click();
    await configure.getByRole('button', { name: 'Apply', exact: true }).click();
    await expect(trigger).toHaveAttribute('title', 'live.room_notice');
    await expect(conditions.getByRole('combobox', { name: 'Value', exact: true })).toHaveValue('Wave');
    await templates.click();
    await dialog.getByRole('button', { name: 'Minimum reward cost' }).click();
    const cost = page.getByRole('dialog', { name: /Configure Minimum reward cost/i });
    await cost.getByRole('combobox').click();
    await page.getByRole('option', { name: '250', exact: true }).click();
    await cost.getByRole('button', { name: 'Apply', exact: true }).click();
    await expect(conditions.getByRole('alert')).toHaveCount(0);
    await editor.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(editor.getByRole('button', { name: 'Delete…' })).toBeEnabled();
    await editor.locator('[data-guide="automation-editor-close"]').click();
    await openTab(page, 'Live feed');
  });
  await page.reload();
  await expect(feed).toContainText('500 KICKs');
  await openTab(page, 'Connections');
  await form.getByRole('button', { name: 'Disconnect', exact: true }).click();
  await page.reload();
  await expect(channel).toHaveValue('sample-channel');
  await expect(form.getByRole('button', { name: 'Connect', exact: true })).toBeEnabled();

  // A saved guest selection takes precedence over the account's own channel.
  await channel.fill('guest-channel');
  await form.getByRole('button', { name: 'Connect', exact: true }).click();
  await expect(feed).toContainText('500 KICKs');
  await page.reload();
  await expect(form.getByText('Revoke Kick access')).toBeVisible();
  await expect(channel).toHaveValue('guest-channel');
  await expect(form.getByRole('button', { name: 'Connect', exact: true })).toBeEnabled();
});

test('Connect offers Kick consent when a channel needs access and keeps the Studio session', async ({ page }) => {
  await page.addInitScript(() => {
    const original = window.fetch;
    const fixture = (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(input instanceof Request ? input.url : String(input), location.href);
      if (url.pathname === '/v1/live/kick/authorize') {
        if (init?.method === 'POST') return Promise.resolve(new Response(null, { status: 503 }));
        return Promise.resolve(Response.json({ uniqueId: null }));
      }
      if (url.pathname === '/v1/live/kick/feed') return Promise.resolve(Response.json({ channels: [] }));
      if (url.pathname === '/v1/live/kick') return Promise.resolve(new Response(null, { status: 403 }));
      return original(input, init);
    };
    Object.defineProperty(window, 'fetch', { configurable: true, writable: true, value: fixture });
  });
  await openController(page);
  const form = page.locator('.web-live');
  await form.getByText('Kick', { exact: true }).click();
  const connect = form.getByRole('button', { name: 'Connect', exact: true });
  const consent = page.getByRole('dialog', { name: 'Authorize my Kick channel' });
  await expect(form.locator('.base-panel__header')).toContainText('Guests can connect to approved channels');
  await expect(form.locator('.live-connect').getByRole('button', { name: 'Authorize my Kick channel' })).toBeVisible();
  await connect.click();
  await expect(consent).toContainText('Studio is signed in');
  await consent.getByRole('button', { name: 'Cancel' }).click();
  await form.locator('#live-handle').fill('private-channel');
  await connect.click();
  await expect(consent).toBeVisible();
  await expect(page.getByText(/Guests can connect to approved channels/)).toHaveCount(1);
  await consent.getByRole('button', { name: 'Continue with Kick' }).click();
  await expect(page.getByText('Kick is unavailable on this server.')).toBeVisible();
  await expect(form.locator('#live-handle')).toHaveValue('private-channel');
});
