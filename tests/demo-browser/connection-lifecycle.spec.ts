import { expect, test } from '@playwright/test';
import { frameMessageType } from '../../src/web/demo/contract.ts';
import type { DemoFrameState, FrameAction } from '../../src/web/demo/frame-messages.ts';

declare global {
  interface Window {
    demoState?: DemoFrameState;
    sendDemoCommand(action: FrameAction): void;
  }
}

// Regression coverage for remakelive-studio#524 PR 1: a visitor connects a simulated
// channel, synthetic events follow the connection lifecycle, and reconnecting
// never replays stale events as new ones. The framed demo hides its playback
// toolbar by design, so playback runs through the documented frame commands
// while connect/disconnect go through the real application form.
test.describe('simulated connection lifecycle', () => {
  test.setTimeout(90_000);

  test('connect, disconnect and reconnect drive the event flow without stale replays', async ({ page }) => {
    // Arrange: frame the demo so the parent page can observe state and send commands.
    await page.route('**/lifecycle-parent.html', route => route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><iframe title="Demo" style="position:fixed;inset:0;width:100%;height:100%;border:0"' +
        ' src="/remakelive-studio/demo/?locale=en&framed=1"></iframe>',
    }));
    await page.addInitScript(({ stateType, commandType }) => {
      if (window.parent !== window) return;
      window.addEventListener('message', event => {
        if (event.source === document.querySelector('iframe')?.contentWindow &&
          event.origin === location.origin && event.data.type === stateType) window.demoState = event.data;
      });
      window.sendDemoCommand = action => {
        document.querySelector('iframe')?.contentWindow?.postMessage(
          { type: commandType, instance: window.demoState?.instance, ...action }, location.origin);
      };
    }, { stateType: frameMessageType.state, commandType: frameMessageType.command });
    await page.goto('/lifecycle-parent.html');
    const frame = page.frameLocator('iframe');
    const state = () => page.evaluate(() => window.demoState);
    const events = async () => (await state())?.events ?? -1;
    const command = (action: FrameAction) => page.evaluate(payload => window.sendDemoCommand(payload), action);
    await expect.poll(async () => (await state())?.ready).toBe(true);

    // Act: connect a sample channel through the real connection form.
    await frame.locator('#live-handle').fill('sample_creator');
    await frame.getByRole('button', { name: 'Connect', exact: true }).click();

    // Assert: the connection reaches its connected state.
    await expect(frame.getByText('Live', { exact: true }).first()).toBeVisible({ timeout: 15000 });

    // Act: start the playback; synthetic events must flow while connected.
    await command({ action: 'play' });
    const baseline = await events();
    await expect.poll(events, { timeout: 15000 }).toBeGreaterThan(baseline);
    const flowing = await events();
    expect(flowing).toBeGreaterThan(0);

    // Act: disconnect through the same form.
    await frame.getByRole('button', { name: 'Disconnect', exact: true }).click();
    await expect(frame.getByText('Offline', { exact: true }).first()).toBeVisible({ timeout: 15000 });

    // Assert: the event flow stops with the connection and never advances while offline.
    const frozen = await events();
    await new Promise(resolve => setTimeout(resolve, 2600));
    expect(await events()).toBe(frozen);
    expect(frozen).toBeGreaterThanOrEqual(flowing);

    // Act: reconnect the same channel and resume the playback.
    await frame.getByRole('button', { name: 'Connect', exact: true }).click();
    await expect(frame.getByText('Live', { exact: true }).first()).toBeVisible({ timeout: 15000 });
    await command({ action: 'play' });

    // Assert: new events arrive after the resume and the counter never replays backwards.
    await expect.poll(events, { timeout: 15000 }).toBeGreaterThan(frozen);
    const resumed = await events();
    expect(resumed).toBeGreaterThan(frozen);
  });
});
