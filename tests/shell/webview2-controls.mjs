// Drive the staged desktop's WebView2 in a disposable Windows runner profile.
import { chromium, expect } from '@playwright/test';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createHash } from 'node:crypto';
import { cp, mkdir, mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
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

async function debugPort(child) {
  const deadline = Date.now() + startup;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw Error('Desktop exited with ' + child.exitCode);
    for (const name of await readdir(profile, { recursive: true })) {
      if (!name.endsWith('DevToolsActivePort')) continue;
      const port = Number((await readFile(join(profile, name), 'utf8')).split('\n')[0]);
      if (Number.isInteger(port) && port > 0 && port <= 65535) return port;
    }
    await delay(polling);
  }
  throw Error('The isolated WebView2 did not start its test endpoint');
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
  const child = spawn(executable, [], {
    cwd: stage,
    stdio: 'inherit',
    env: {
      ...process.env,
      TIKTOOLS_HOME: join(home, 'data'),
      TIKTOOLS_CLOUD_ORIGIN: '',
      WEBVIEW2_USER_DATA_FOLDER: profile,
      WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: '--remote-debugging-port=0 --remote-debugging-address=127.0.0.1',
    },
  });
  const exited = once(child, 'exit');
  try {
    const port = await debugPort(child);
    const browser = await chromium.connectOverCDP('http://127.0.0.1:' + port, { timeout: startup });
    try {
      const [context] = browser.contexts();
      const page = context.pages()[0] ?? await context.waitForEvent('page', { timeout: startup });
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
