import { expect, test, type Locator, type Page } from '@playwright/test';
import { frameMessageType } from '../../src/web/demo/contract.ts';
import type { DemoFrameState } from '../../src/web/demo/frame-messages.ts';
import { demoTestId } from '../../src/web/demo/test-ids.ts';

declare global {
  interface Window {
    frameReport?: {
      origin: string;
      state: DemoFrameState;
    };
  }
}

const instance = 'docs-bridge';
const theme = { type: frameMessageType.command, instance, action: 'theme', value: 'dark' };
const parentPath = '/frame-parent.html';

async function openFrame(page: Page, baseURL: string | undefined, parent = parentPath) {
  const demo = new URL('/remakelive-studio/demo/', baseURL);
  demo.search = `?scenario=feed&embed=feed&locale=en&events=0&theme=light&framed=1&fit=1&instance=${instance}`;
  if (parent !== parentPath && demo.hostname === '127.0.0.1') {
    // The intercepted parent is outside Chromium's loopback address space.
    await page.route('**/remakelive-studio/demo/**', async route => route.fulfill({ response: await route.fetch() }));
  }
  await page.route(`**${parentPath}`, route => route.fulfill({
    contentType: 'text/html',
    body: `<!doctype html><iframe title="Demo" width="1280" height="800" sandbox="allow-scripts"
      referrerpolicy="no-referrer" src="${demo}"></iframe><iframe title="Sibling" srcdoc=""></iframe>`,
  }));
  await page.addInitScript(stateType => {
    if (window !== window.parent) return;
    window.addEventListener('message', event => {
      if (event.source === document.querySelector('iframe')?.contentWindow && event.data?.type === stateType) {
        window.frameReport = { origin: event.origin, state: event.data };
      }
    });
  }, frameMessageType.state);
  await page.goto(parent);
  const frame = page.frameLocator('iframe[title="Demo"]');
  await expect(frame.getByTestId(demoTestId.metrics)).not.toBeEmpty();
  const root = frame.locator('html');
  await expect(root).toHaveAttribute('data-theme', 'light');
  // Acknowledge delivery after the demo's own listener, even for rejected commands.
  await root.evaluate(() => {
    window.addEventListener('message', event => event.ports[0]?.postMessage(document.documentElement.dataset.theme));
  });
  return root;
}

async function sendFrom(sender: Locator, data: object) {
  return sender.evaluate((_, command) => {
    const target = window.top?.frames[0];
    if (!target) throw Error('Missing demo frame');
    const channel = new MessageChannel();
    return new Promise<string>(resolve => {
      channel.port1.onmessage = event => {
        channel.port1.close();
        resolve(event.data);
      };
      target.postMessage(command, '*', [channel.port2]);
    });
  }, data);
}

test('opaque demo accepts bounded controls only from its parent for the requested instance', async ({ page, baseURL }) => {
  const root = await openFrame(page, baseURL);
  const report = () => page.evaluate(() => window.frameReport);
  await expect.poll(report).toMatchObject({
    origin: 'null', state: { instance, ready: true, events: 0, height: expect.any(Number) },
  });
  const height = (await report())?.state.height;
  expect(Number.isInteger(height)).toBe(true);
  expect(height).toBeGreaterThanOrEqual(400);
  expect(height).toBeLessThanOrEqual(1200);

  await test.step('the sandbox blocks parent DOM and real storage', async () => {
    const failures = await root.evaluate(() => {
      const reads = [() => window.parent.document, () => window.parent.localStorage, () => localStorage, () => sessionStorage];
      return reads.map(read => {
        try {
          read();
          return 'allowed';
        } catch (error) {
          return error instanceof DOMException ? error.name : 'unexpected error';
        }
      });
    });
    expect(failures).toEqual(Array(4).fill('SecurityError'));
  });

  const parent = page.locator('html');
  await test.step('reject malformed commands, another instance and a same-origin sibling', async () => {
    expect(await sendFrom(parent, { ...theme, value: ['dark'] })).toBe('light');
    expect(await sendFrom(parent, { ...theme, extra: true })).toBe('light');
    expect(await sendFrom(parent, { ...theme, type: frameMessageType.state })).toBe('light');
    expect(await sendFrom(parent, { ...theme, instance: 'other' })).toBe('light');
    const sibling = page.frameLocator('iframe[title="Sibling"]').locator('html');
    expect(await sendFrom(sibling, theme)).toBe('light');
  });

  await test.step('apply parent theme and advance the feed', async () => {
    expect(await sendFrom(parent, theme)).toBe('dark');
    await expect(root).toHaveAttribute('data-theme', 'dark');
    await sendFrom(parent, { type: frameMessageType.command, instance, action: 'step' });
    await expect.poll(report).toMatchObject({ origin: 'null', state: { instance, events: 1, paused: true } });
  });
});

test('a foreign parent cannot receive demo state or issue commands even with the instance', async ({ page, baseURL }) => {
  await openFrame(page, baseURL, `http://127.0.0.1:4173${parentPath}`);
  expect(await sendFrom(page.locator('html'), theme)).toBe('light');
  expect(await page.evaluate(() => window.frameReport)).toBeUndefined();
});
