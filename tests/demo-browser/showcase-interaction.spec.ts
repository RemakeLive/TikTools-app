import { expect, test, type Page } from '@playwright/test';
import { frameMessageType } from '../../src/web/demo/contract.ts';
import type { DemoFrameState, FrameAction } from '../../src/web/demo/frame-messages.ts';

declare global {
  interface Window {
    demoState?: DemoFrameState;
    sendShowcaseCommand(action: FrameAction): void;
  }
}

async function openShowcase(page: Page, pace = 1, query = '') {
  await page.route('**/showcase-test-parent.html', route => route.fulfill({
    contentType: 'text/html',
    body: '<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1">' +
      '<iframe sandbox="allow-scripts allow-downloads" title="Demo" style="position:fixed;inset:0;width:100%;height:100%;border:0"' +
      ` src="/remakelive-studio/demo/?locale=en&showcase=1&framed=1&instance=showcase&theme=dark&pace=${pace}${query}"></iframe>`,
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
      await page.goto('/remakelive-studio/demo/?locale=en&showcase=1&pace=2');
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

    test('waits for the visitor to enter a creator and submit the connection', async ({ page }) => {
      await openShowcase(page, 1, '&route=/connections');
      const frame = page.frameLocator('iframe[title="Demo"]');
      const creator = frame.locator('#live-handle');
      await expect(creator).toHaveValue('');
      await page.evaluate(() => window.sendShowcaseCommand({ action: 'showcase-goto', value: 0 }));
      await expect(creator).toBeFocused();
      await expect(frame.getByRole('button', { name: 'Connect', exact: true })).toBeDisabled();
      await creator.fill('my_example');
      await expect(creator).toHaveValue('my_example');
      if (mobile) await frame.getByRole('button', { name: 'Connect', exact: true }).click();
      else await creator.press('Enter');
      await expect(frame.locator('[data-guide="feed-workspace"]')).toBeVisible();
      await expect.poll(() => page.evaluate(() => window.demoState?.events)).toBeGreaterThan(0);
      await expect(frame.locator('.stage-workspace')).toHaveCount(0);
    });

    test('finds the overlay plugin and triggers a configured alert inside the landing demo', async ({ page }) => {
      const requests: string[] = [];
      page.on('request', request => {
        if (/\/install-[^/]+\.js$/.test(request.url())) requests.push(request.url());
      });
      await openShowcase(page, 1, '&route=/connections');
      const frame = page.frameLocator('iframe[title="Demo"]');
      await frame.locator('#live-handle').fill('creator_test');
      await frame.getByRole('button', { name: 'Connect', exact: true }).click();
      await expect(frame.locator('[data-guide="feed-workspace"]')).toBeVisible();
      await page.evaluate(() => window.sendShowcaseCommand({ action: 'showcase-goto', value: 4 }));
      const search = frame.getByRole('searchbox').first();
      await expect(search).toHaveValue('Overlay', { timeout: 15000 });
      await expect(frame.getByText('Chat Games')).toHaveCount(0);
      expect(requests).toHaveLength(0);
      const projection = frame.locator('.stage-projection');
      await expect(projection).toHaveCount(0);

      await frame.getByRole('button', { name: /review and install/i }).click();
      await frame.getByRole('button', { name: 'Install', exact: true }).click();
      await frame.locator('[data-kind="gift"]').click();
      expect(requests).toHaveLength(1);
      await expect(projection).toHaveCount(1);
      await expect(projection).toBeHidden();
      const input = frame.getByRole('textbox', { name: 'Alert message' });
      await input.fill('');
      await expect(frame.locator('.stage-play')).toBeDisabled();
      await input.fill('Thank you {name} for {gift}!');
      await frame.getByRole('button', { name: '10 s', exact: true }).click();
      await frame.locator('.stage-play').click();
      const studio = frame.frameLocator('iframe[title="Stage Engine"]');
      await expect(studio.locator('.project-title input')).toHaveValue('Gift', { timeout: 20000 });
      await expect(studio.frameLocator('iframe').getByText('Thank you Luna for Rose!')).toBeVisible();
      const mirror = frame.frameLocator('.stage-projection').frameLocator('iframe');
      await expect(mirror.getByText('Thank you Luna for Rose!')).toBeVisible();
      await expect(mirror.locator('[data-gift="rose"]')).toBeVisible();
      if (mobile) {
        const actions = frame.locator('.stage-controls button');
        const heights = await actions.evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().height));
        expect(heights).toHaveLength(3);
        expect(Math.min(...heights)).toBeGreaterThanOrEqual(44);
        const expand = frame.getByRole('button', { name: 'Expand editor' });
        const editor = frame.locator('iframe[title="Stage Engine"]');
        const before = await editor.evaluate(node => node.clientHeight);
        await expand.click();
        await expect.poll(() => editor.evaluate(node => node.clientHeight)).toBeGreaterThan(before);
        await expand.click();
        await expect(studio.locator('.project-title input')).toHaveValue('Gift');
      }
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

test('guided playback types an example and waits at Connect and the Stage installation review', async ({ page }) => {
  await openShowcase(page, 4, '&route=/connections');
  const frame = page.frameLocator('iframe[title="Demo"]');
  await expect.poll(() => page.evaluate(() => window.demoState?.ready)).toBe(true);
  await page.evaluate(() => window.sendShowcaseCommand({ action: 'showcase-play' }));
  await expect(frame.locator('#live-handle')).toHaveValue('demo_creator');
  expect(await page.evaluate(() => window.demoState?.events)).toBe(0);
  await frame.getByRole('button', { name: 'Connect', exact: true }).click();
  const install = frame.getByRole('button', { name: 'Install', exact: true });
  await expect(install).toBeVisible({ timeout: 16000 });
  await expect(frame.locator('.stage-workspace')).toHaveCount(0);
  await install.click();
  await frame.locator('[data-kind="follow"]').click();
  await frame.locator('.stage-play').click();
  const stage = frame.frameLocator('iframe[title="Stage Engine"]').frameLocator('iframe');
  await expect(stage.getByText('Welcome, Luna!')).toBeVisible({ timeout: 15000 });
});

test('the unattended tour connects, installs the demo package and projects the same Stage scene', async ({ page }) => {
  await openShowcase(page, 4, '&route=/connections');
  const frame = page.frameLocator('iframe[title="Demo"]');
  await expect.poll(() => page.evaluate(() => window.demoState?.ready)).toBe(true);
  await page.evaluate(() => window.sendShowcaseCommand({ action: 'showcase-play' }));
  await expect(frame.locator('.showcase__cursor')).toHaveAttribute('data-visible', 'true');
  await expect(frame.locator('#live-handle')).toHaveValue('demo_creator');
  await expect(frame.locator('[data-guide="package-confirm"]')).toBeVisible({ timeout: 20000 });
  await expect(frame.locator('.stage-play')).toBeVisible();
  const output = frame.frameLocator('.stage-projection').frameLocator('iframe');
  const studio = frame.frameLocator('iframe[title="Stage Engine"]').frameLocator('iframe');
  await expect(studio.getByText('Luna sent Rose!')).toBeVisible({ timeout: 15000 });
  await expect(output.getByText('Luna sent Rose!')).toBeVisible();
  const mesh = output.locator('[data-gift="rose"] canvas');
  await expect(mesh).toBeVisible();
  if (await page.evaluate(() => Boolean(document.createElement('canvas').getContext('webgl2')))) {
    await expect(mesh).toHaveAttribute('data-rendered', 'true');
  }
  await expect(frame.locator('.stage-projection')).toHaveCSS('pointer-events', 'none');
  await expect.poll(() => page.evaluate(() => window.demoState?.showcase)).toMatchObject({ paused: true, done: true });
});

test('a visitor can override the suggested name and pause the timeout', async ({ page }) => {
  await openShowcase(page, 4, '&route=/connections');
  const frame = page.frameLocator('iframe[title="Demo"]');
  await expect.poll(() => page.evaluate(() => window.demoState?.ready)).toBe(true);
  await page.evaluate(() => window.sendShowcaseCommand({ action: 'showcase-play' }));
  const name = frame.locator('#live-handle');
  await expect(name).toHaveValue('demo_creator');
  await name.fill('my_channel');
  await page.evaluate(() => window.sendShowcaseCommand({ action: 'showcase-pause' }));
  const pastIdleResume = 3000;
  await new Promise(resolve => setTimeout(resolve, pastIdleResume));
  await expect(name).toHaveValue('my_channel');
  await expect(frame.locator('.showcase__cursor')).not.toHaveAttribute('data-visible', 'true');
  await page.evaluate(() => window.sendShowcaseCommand({ action: 'showcase-play' }));
  await expect(frame.getByText('@my_channel', { exact: true }).first()).toBeVisible();
});
