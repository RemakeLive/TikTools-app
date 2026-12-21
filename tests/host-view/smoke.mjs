import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { isAbsolute } from 'node:path';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { createInterface } from 'node:readline';
import { chromium } from '@playwright/test';

const [driver, worker, renderer] = process.argv.slice(2);
if (!driver || !isAbsolute(driver) || !worker || !renderer || !isAbsolute(worker) || !isAbsolute(renderer)) {
  throw new Error('Pass absolute paths to the conformance driver, prebuilt worker and bundled SDK renderer.');
}
const fixture = fileURLToPath(new URL('./counter.js', import.meta.url));
const browser = await chromium.launch({
  ...(process.env.HOST_VIEW_BROWSER ? { executablePath: process.env.HOST_VIEW_BROWSER } : {}),
});
try {
  const child = spawn(driver, [worker, fixture], { env: {}, stdio: ['pipe', 'pipe', 'inherit'] });
  const lines = createInterface({ input: child.stdout });
  const replies = lines[Symbol.asyncIterator]();
  let failed;
  child.on('error', error => { failed = error; });
  child.stdin.on('error', error => { failed = error; });
  async function read() {
    const result = await replies.next();
    if (result.done || failed) throw failed ?? new Error('Worker closed without a response');
    return JSON.parse(result.value);
  }
  const exited = once(child, 'exit');
  void exited.catch(() => {});
  const deadline = setTimeout(() => child.kill(), 10_000);
  try {
    const initial = await read();
    const page = await browser.newPage();
    await page.setContent('<main id="plugin"></main>');
    await page.exposeFunction('hostViewEvent', async event => {
      child.stdin.write(JSON.stringify(event) + '\n');
      return read();
    });
    await page.addScriptTag({ path: renderer });
    await page.evaluate(tree => {
      const view = globalThis.TikToolsHostView.createHostView(document.querySelector('#plugin'), async event => {
        view.render(await globalThis.hostViewEvent(event));
      });
      view.render(tree);
    }, initial);
    const count = page.getByRole('button', { name: 'Count: 0' });
    await count.click();
    const updated = page.getByRole('button', { name: 'Count: 1' });
    await updated.waitFor();
    assert.equal(await updated.evaluate(node => node === document.activeElement), true);
    assert.equal(await page.locator('iframe').count(), 0);
    child.stdin.end();
    assert.deepEqual(await exited, [0, null]);
    console.log('PASS: Chromium rendered a real rquickjs worker view and returned its click without an iframe');
  } finally {
    clearTimeout(deadline);
    lines.close();
    child.kill();
  }
} finally {
  await browser.close();
}
