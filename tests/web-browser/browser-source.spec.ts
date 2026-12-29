import { createServer } from 'node:http';
import { expect, test } from '@playwright/test';
import { createControllerLogin, installStage } from './workspace.ts';

const signIn = createControllerLogin();

test('an external streaming page embeds the private player without a Studio session', async ({ page, browser }) => {
  await signIn(page);
  await installStage(page);
  await expect(page.locator('[data-overlay-url] input')).toHaveValue(/overlay\.html#token=/);
  const url = await page.locator('[data-overlay-url] input').inputValue();
  const context = await browser.newContext();
  const server = createServer((_request, response) => {
    response.setHeader('Content-Type', 'text/html');
    response.end('<iframe title="Source" width="320" height="568" sandbox="allow-scripts allow-same-origin"></iframe>');
  });
  try {
    // Use a real loopback origin so the host and player share a network address space.
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Missing streaming page address');
    const host = await context.newPage();
    await host.goto(`http://127.0.0.1:${address.port}/`);
    const failures: string[] = [];
    host.on('pageerror', error => failures.push(error.name));
    host.on('request', request => {
      if (request.headers().authorization) failures.push('Unexpected authorization');
    });
    await host.addInitScript(() => {
      Object.defineProperty(AbortSignal, 'any', { value: undefined });
    });
    const frame = host.locator('iframe');
    await frame.evaluate((node, src) => node.setAttribute('src', src), url);
    const player = host.frameLocator('iframe');
    const body = player.locator('body');
    await expect(body).toHaveAttribute('data-ready', 'true');
    await expect(body).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
    const alert = player.locator('[data-overlay-alert] strong');
    await expect(alert).toHaveCount(0);
    await page.locator('[data-overlay-test]').getByRole('button').click();
    await expect(alert).toHaveText('Luna sent Rose!');
    await expect(alert).toBeInViewport({ ratio: 1 });
    await frame.evaluate(node => {
      node.setAttribute('width', '640');
      node.setAttribute('height', '360');
    });
    await expect(body).toHaveCSS('width', '640px');
    await expect(alert).toBeInViewport({ ratio: 1 });
    expect(failures).toEqual([]);
  } finally {
    server.close();
    await context.close();
  }
});
