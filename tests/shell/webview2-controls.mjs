// Drive the staged desktop's WebView2 in a disposable Windows runner profile.
import { chromium, expect } from '@playwright/test';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createHash } from 'node:crypto';
import { cp, mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const startup = 60_000;
const polling = 250;
const cleanupInterval = 200;
const home = await mkdtemp(join(tmpdir(), 'tiktools-controls-'));
const stage = join(home, 'TikTools');
const profile = join(home, 'webview');
const executable = join(stage, 'tiktools-desktop.exe');

async function availablePort() {
  const server = createServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address();
  await new Promise(resolve => server.close(resolve));
  return port;
}

async function waitForDesktop(child, endpoint) {
  const deadline = Date.now() + startup;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw Error('Desktop exited with ' + child.exitCode);
    const targets = await fetch(endpoint + '/json/list', { signal: AbortSignal.timeout(2000) })
      .then(response => response.json()).catch(() => []);
    if (targets.some(target => target.url.startsWith('http://tiktools.app/'))) return;
    await delay(polling);
  }
  throw Error('The staged WebView2 target was unavailable');
}

async function verify(page) {
  page.setDefaultTimeout(startup);
  await page.locator('.app-layout').first().waitFor();
  await page.evaluate(() => { location.hash = '#/rankings'; });
  await page.getByRole('button', { name: 'New ranking' }).click();
  await page.getByText('Ranking ID', { exact: true }).click();
  await expect(page.getByLabel('Ranking ID', { exact: true })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByLabel('Creator ID', { exact: true })).toBeFocused();
  const advanced = page.getByRole('button', { name: 'Advanced options' });
  await advanced.click();
  await expect(advanced).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(advanced).toHaveAttribute('aria-expanded', 'false');
  await page.keyboard.press('Enter');
  await expect(advanced).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Tab');
  const top = page.getByRole('spinbutton', { name: 'Top entries' });
  await expect(top).toBeFocused();
  await page.keyboard.press('Tab');
  await page.getByText('Top entries', { exact: true }).click();
  await expect(top).toBeFocused();
}

async function run() {
  await mkdir(profile);
  await mkdir(stage);
  await cp('dist/web', join(stage, 'web'), { recursive: true });
  await cp(process.argv[2], executable);
  const digest = createHash('sha256').update(await readFile(executable)).digest('hex');
  const port = await availablePort();
  const endpoint = 'http://127.0.0.1:' + port;
  const child = spawn(executable, [], {
    cwd: stage,
    stdio: 'inherit',
    env: {
      ...process.env,
      TIKTOOLS_HOME: join(home, 'data'),
      TIKTOOLS_CLOUD_ORIGIN: '',
      WEBVIEW2_USER_DATA_FOLDER: profile,
      WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: '--remote-debugging-port=' + port + ' --remote-debugging-address=127.0.0.1',
    },
  });
  const exited = once(child, 'exit');
  try {
    await waitForDesktop(child, endpoint);
    const browser = await chromium.connectOverCDP(endpoint, { timeout: startup });
    try {
      const [context] = browser.contexts();
      const page = context.pages().find(item => item.url().startsWith('http://tiktools.app/'));
      if (!page) throw Error('Expected the packaged application page');
      await verify(page);
      console.log('PASS packaged Rankings labels, keyboard and disclosure', process.env.GITHUB_SHA, digest, browser.version());
    } finally {
      await browser.close();
    }
  } finally {
    child.kill();
    await exited;
  }
}

try {
  await run();
} finally {
  await rm(home, { recursive: true, force: true, maxRetries: 10, retryDelay: cleanupInterval });
}
