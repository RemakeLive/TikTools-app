import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { frameMessageType } from '../../src/web/demo/contract.ts';
import type { DemoFrameState, FrameAction } from '../../src/web/demo/frame-messages.ts';

declare global {
  interface Window {
    demoState?: DemoFrameState;
    sendShowcaseCommand(action: FrameAction): void;
  }
}

async function openShowcase(page: Page, pace = 1) {
  await page.route('**/showcase-test-parent.html', route => route.fulfill({
    contentType: 'text/html',
    body: '<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1">' +
      '<iframe sandbox="allow-scripts allow-downloads" title="Demo" style="position:fixed;inset:0;width:100%;height:100%;border:0"' +
      ` src="/TikTools-app/demo/?locale=en&showcase=1&framed=1&instance=showcase&theme=dark&pace=${pace}"></iframe>`,
  }));
  await page.addInitScript(({ stateType, commandType }) => {
    if (window.parent !== window) return;
    window.addEventListener('message', event => {
      if (event.source === document.querySelector('iframe')?.contentWindow &&
        event.origin === 'null' && event.data.type === stateType) window.demoState = event.data;
    });
    window.sendShowcaseCommand = action => {
      document.querySelector('iframe')?.contentWindow?.postMessage({ type: commandType, instance: window.demoState?.instance, ...action }, '*');
    };
  }, { stateType: frameMessageType.state, commandType: frameMessageType.command });
  await page.goto('/showcase-test-parent.html');
}

test.describe('phone autoplay', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('each showcase loop returns to the stream after the phone inspector hides it', async ({ page }) => {
    await openShowcase(page, 4);
    const frame = page.frameLocator('iframe[title="Demo"]');
    const stream = frame.locator('.feed-page__stream');
    const stage = frame.locator('[data-guide="feed-stage"]');
    const inspector = frame.locator('[data-guide="feed-inspector-profile"]');
    const alerts = frame.locator('[data-guide="plugin-workspace"]');
    const eventCount = () => page.evaluate(() => window.demoState?.events ?? 0);

    for (let cycle = 0; cycle < 2; cycle++) {
      await expect(inspector).toBeVisible({ timeout: 10000 });
      await expect(stream).toHaveAttribute('inert', '');
      await expect(alerts).toBeVisible({ timeout: 10000 });
      const before = await eventCount();
      await expect(stage).toBeVisible({ timeout: 10000 });
      await expect(stream).not.toHaveAttribute('inert');
      await expect.poll(eventCount).toBeGreaterThanOrEqual(before + 6);
    }
  });
});

for (const mobile of [false, true]) {
  test.describe(mobile ? 'phone' : 'desktop', () => {
    test.use({ viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 }, isMobile: mobile, hasTouch: mobile });
    test('fresh playback opens the selected event before its matching profile', async ({ page }) => {
      await page.addInitScript(() => {
        const observer = new MutationObserver(() => {
          const details = document.querySelector('[data-guide="feed-inspector-details"]');
          const handle = details?.querySelector('.event-details__handle')?.textContent;
          if (handle && details?.querySelector('[data-guide="feed-inspector-open-profile"]')) {
            document.documentElement.dataset.showcaseViewer = handle;
            observer.disconnect();
          }
        });
        observer.observe(document, { childList: true, subtree: true });
      });
      await page.goto('/TikTools-app/demo/?locale=en&showcase=1&pace=2');
      const root = page.locator('html');
      await expect(root).toHaveAttribute('data-showcase-viewer', /^@.+/, { timeout: 12000 });
      const handle = await root.getAttribute('data-showcase-viewer');
      if (!handle) throw Error('No event selected');
      await expect(page.locator('[data-guide="feed-inspector-profile"]')).toContainText(handle);
    });

    test('returning from a cached viewer profile restores the event stream', async ({ page }) => {
      await openShowcase(page);
      const frame = page.frameLocator('iframe[title="Demo"]');
      const stage = frame.locator('[data-guide="feed-stage"]');
      await expect.poll(() => page.evaluate(() => window.demoState?.events)).toBeGreaterThan(0);
      await page.evaluate(() => window.sendShowcaseCommand({ action: 'showcase-pause' }));
      await page.evaluate(() => window.sendShowcaseCommand({ action: 'showcase-goto', value: 1 }));
      await expect(frame.locator('[data-guide="feed-inspector-profile"]')).toBeVisible();
      if (mobile) {
        await expect(frame.locator('.feed-page__stream')).toHaveAttribute('inert', '');
        await expect(stage).toBeHidden();
      }
      await page.evaluate(() => window.sendShowcaseCommand({ action: 'showcase-goto', value: 3 }));
      await expect(frame.locator('[data-guide="points-leaderboard"]')).toBeVisible();
      await page.evaluate(() => window.sendShowcaseCommand({ action: 'showcase-goto', value: 0 }));
      await expect(stage).toBeVisible();
      await expect(frame.locator('.feed-page__stream')).not.toHaveAttribute('inert');
    });

    test('finds the overlay plugin and triggers a configured alert inside the landing demo', async ({ page }) => {
      const requests: string[] = [];
      page.on('request', request => {
        if (/\/install-[^/]+\.js$/.test(request.url())) requests.push(request.url());
      });
      await openShowcase(page);
      const frame = page.frameLocator('iframe[title="Demo"]');
      await expect.poll(() => page.evaluate(() => window.demoState?.ready)).toBe(true);
      await page.evaluate(() => window.sendShowcaseCommand({ action: 'showcase-goto', value: 4 }));
      const code = frame.getByRole('textbox', { name: 'Alert.vue' });
      await expect(code).toBeVisible();
      const preview = frame.frameLocator('iframe[title="Preview"]').frameLocator('iframe');
      await expect(preview.locator('strong')).toHaveText('Luna sent Rose!', { timeout: 15000 });
      await code.press('Escape');
      await frame.getByRole('tab', { name: /browse|explore|discover/i }).first().click();
      const search = frame.getByRole('searchbox').first();
      await search.fill('Overlay');
      await expect(frame.getByText('Chat Games')).toHaveCount(0);
      await search.fill('chat');
      await expect(frame.getByText('Chat Games').first()).toBeVisible();
      await search.fill('Stage Alerts');
      await expect(frame.getByText('Chat Games')).toHaveCount(0);
      await frame.getByText('Stage Alerts', { exact: true }).last().click();
      await frame.getByRole('button', { name: 'Configure alerts' }).click();

      const editor = frame.frameLocator('iframe[title="Configure alerts"]');
      const sample = editor.locator('article');
      const message = editor.locator('#message');
      await message.fill('Cheers {name}!');
      expect(requests).toHaveLength(1);
      expect(await editor.locator('html').evaluate(() => window.origin)).toBe('null');
      await editor.locator('#accent').selectOption('mint');
      await editor.locator('#seconds').selectOption('10');
      await editor.locator('#save').click();
      await expect(editor.locator('output')).toContainText('Saved');
      await editor.locator('#preview').click();
      await expect(sample).toHaveAttribute('data-accent', 'mint');
      await expect(sample).toContainText('Cheers Luna!');
      await editor.locator('summary').click();
      const received: string[] = [];
      page.on('download', download => received.push(download.suggestedFilename()));
      const exportButton = editor.getByRole('button', { name: 'Export JSON' });
      await exportButton.evaluate(button => {
        // Neither a synthetic click nor a second port with the right source and
        // origin can use the current instance's download capability.
        (button as HTMLButtonElement).click();
        const { port1, port2 } = new MessageChannel();
        window.parent.postMessage('tiktools:plugin-port:v1', '*', [port2]);
        port1.postMessage({ id: 1, name: 'close', value: null });
        port1.close();
      });
      await message.fill('Unsaved for {name}');
      expect(received).toEqual([]);
      const downloading = page.waitForEvent('download', { timeout: 5000 });
      await exportButton.click();
      const download = await downloading;
      expect(download.suggestedFilename()).toBe('main.json');
      const scene = JSON.parse(await readFile(await download.path(), 'utf8'));
      expect(scene.gift.message).toBe('Unsaved for {name}');
      expect(received).toEqual(['main.json']);
      await message.press('Escape');
      const back = frame.getByRole('region', { name: 'Stage Alerts' }).getByRole('button', { name: 'Back' });
      await expect(frame.getByRole('button', { name: 'Configure alerts' })).toBeFocused();
      await expect.poll(() => page.evaluate(() => window.demoState?.showcase?.paused)).toBe(true);

      await back.press('Enter');
      if (mobile) await frame.getByRole('button', { name: 'Toggle sidebar' }).tap();
      await frame.getByRole('link', { name: 'Stage Alerts', exact: true }).click();
      await expect(message).toHaveValue('Cheers {name}!');
      await message.press('Escape');
      await frame.getByText('Stage Alerts', { exact: true }).last().click();
      const link = frame.getByRole('link', { name: /Download Stage Alerts for desktop/ });
      await expect(link).toHaveAttribute('href', /plugins-example-tiktools\/releases\/tag\/stage-alerts-v0\.4\.0$/);
      const configure = frame.getByRole('button', { name: 'Configure alerts' });
      await configure.press('Enter');
      await expect(message).toHaveValue('Cheers {name}!');
      await message.press('Escape');
      await expect(configure).toBeFocused();
    });

    test('manual navigation pauses the showcase until explicit resume', async ({ page }) => {
      const errors: string[] = [];
      page.on('pageerror', error => errors.push(error.message));
      await openShowcase(page);
      const frame = page.frameLocator('iframe');
      const state = () => page.evaluate(() => window.demoState);
      await expect.poll(async () => (await state())?.events).toBeGreaterThan(0);
      await expect.poll(async () => (await state())?.showcase?.paused).toBe(false);
      const before = (await state())?.showcase?.step;
      await frame.locator('body').evaluate(el => { if (el instanceof HTMLElement) el.click(); });
      expect((await state())?.showcase?.paused).toBe(false);
      const sidebar = frame.getByRole('button', { name: 'Toggle sidebar' });
      if (mobile) await sidebar.tap();
      const points = frame.getByText('Points', { exact: true }).first();
      if (mobile) await points.tap();
      else await points.click();
      await expect.poll(async () => (await state())?.showcase).toMatchObject({ step: before, paused: true });
      await expect(frame.locator('[data-guide="points-leaderboard"]')).toBeVisible();
      const events = (await state())?.events;
      await expect(frame.locator('.showcase')).not.toHaveAttribute('data-on', 'true');
      // Observe a full interval, not just an immediately successful assertion.
      await new Promise(resolve => setTimeout(resolve, 1200));
      expect((await state())?.events).toBe(events);
      await expect(frame.locator('[data-guide="points-leaderboard"]')).toBeVisible();
      await page.evaluate(() => window.sendShowcaseCommand({ action: 'showcase-play' }));
      await expect.poll(async () => (await state())?.showcase?.paused).toBe(false);
      await expect(frame.locator('[data-guide="feed-stage"]')).toBeVisible();
      await frame.locator('body').press('Tab');
      await expect.poll(async () => (await state())?.showcase?.paused).toBe(true);
      await page.evaluate(() => window.sendShowcaseCommand({ action: 'showcase-goto', value: 3 }));
      await expect(frame.locator('[data-guide="points-leaderboard"]')).toBeVisible();
      await expect.poll(async () => (await state())?.showcase).toMatchObject({ step: 3, paused: true });
      // Hold the lazy page load while the scripted route is pending. Choosing
      // that same page manually must not get mistaken for the aborted push.
      let releaseRoute: () => void = () => {};
      let routeRequested: () => void = () => {};
      const held = new Promise<void>(resolve => { releaseRoute = resolve; });
      const requested = new Promise<void>(resolve => { routeRequested = resolve; });
      await page.route('**/AutomationsPage-*.js', async route => {
        routeRequested();
        await held;
        await route.continue();
      });
      try {
        await page.evaluate(() => window.sendShowcaseCommand({ action: 'showcase-goto', value: 2 }));
        await requested;
        const automations = frame.getByText('Automations', { exact: true }).first();
        if (mobile && !await automations.isVisible()) await sidebar.tap();
        if (mobile) await automations.tap();
        else await automations.click();
      } finally { releaseRoute(); }
      await expect(frame.locator('[data-guide="automation-library"]')).toBeVisible();
      await expect.poll(async () => (await state())?.showcase?.paused).toBe(true);
      expect(errors).toEqual([]);
    });
  });
}
