import { expect, test } from '@playwright/test';
import { frameMessageType } from '../../src/web/demo/contract.ts';
import type { DemoFrameState, FrameAction } from '../../src/web/demo/frame-messages.ts';

declare global {
  interface Window {
    demoState?: DemoFrameState;
    sendShowcaseCommand(action: FrameAction): void;
  }
}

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

    test('manual navigation pauses the showcase until explicit resume', async ({ page }) => {
      const errors: string[] = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.route('**/showcase-test-parent.html', route => route.fulfill({
        contentType: 'text/html',
        body: '<!doctype html><iframe title="Demo" style="position:fixed;inset:0;width:100%;height:100%;border:0"' +
          ' src="/TikTools-app/demo/?locale=en&showcase=1&framed=1"></iframe>',
      }));
      await page.addInitScript(({ stateType, commandType }) => {
        if (window.parent !== window) return;
        window.addEventListener('message', event => {
          if (event.source === document.querySelector('iframe')?.contentWindow &&
            event.origin === location.origin && event.data.type === stateType) window.demoState = event.data;
        });
        window.sendShowcaseCommand = action => {
          document.querySelector('iframe')?.contentWindow?.postMessage({ type: commandType, instance: window.demoState?.instance, ...action }, location.origin);
        };
      }, { stateType: frameMessageType.state, commandType: frameMessageType.command });
      await page.goto('/showcase-test-parent.html');
      const frame = page.frameLocator('iframe');
      const state = () => page.evaluate(() => window.demoState);
      await expect.poll(async () => (await state())?.events).toBeGreaterThan(0);
      await expect.poll(async () => (await state())?.showcase?.paused).toBe(false);
      const before = (await state())?.showcase?.step;
      await frame.locator('body').evaluate(el => { if (el instanceof HTMLElement) el.click(); });
      expect((await state())?.showcase?.paused).toBe(false);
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
        if (mobile) await automations.tap();
        else await automations.click();
      } finally { releaseRoute(); }
      await expect(frame.locator('[data-guide="automation-library"]')).toBeVisible();
      await expect.poll(async () => (await state())?.showcase?.paused).toBe(true);
      expect(errors).toEqual([]);
    });
  });
}
