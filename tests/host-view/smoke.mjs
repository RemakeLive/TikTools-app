import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { isAbsolute, join } from 'node:path';
import { createInterface } from 'node:readline';
import { chromium } from '@playwright/test';

const [driver, worker, renderer, assetDirectory, mode = "html"] = process.argv.slice(2);
if (![driver, worker, renderer].every(path => path && isAbsolute(path))) {
  throw new Error('Pass absolute paths to the driver, worker and SDK browser bundle.');
}
const readAsset = name => assetDirectory
  ? readFile(join(assetDirectory, name), 'utf8')
  : readFile(new URL('./panel/' + name, import.meta.url), 'utf8');
const [css, script] = await Promise.all([readAsset('style.css'), readAsset('script.js')]);
const html = mode === 'vue-source' ? undefined : await readAsset('index.html');
const temp = await mkdtemp(join(tmpdir(), 'tiktools-plugin-view-'));
const shellQuote = value => "'" + value.replaceAll("'", "'\\''") + "'";
try {
  // Never fall back to running the worker directly if namespace isolation fails.
  const lib = await realpath('/lib');
  const lib64 = await realpath('/lib64');
  const args = ['--unshare-all', '--die-with-parent', '--new-session', '--cap-drop', 'ALL',
    '--clearenv', '--ro-bind', '/usr/lib', '/usr/lib', '--ro-bind', lib, '/lib', '--ro-bind', lib64, '/lib64',
    '--ro-bind', worker, '/worker', '--', '/worker'];
  const launcher = join(temp, 'launch');
  await writeFile(launcher, '#!/bin/sh\nexec /usr/bin/bwrap ' + args.map(shellQuote).join(' ') + '\n', { mode: 0o700 });
  // Report the exact Bubblewrap startup error before the driver hides worker stderr.
  const ready = execFileSync(launcher, [], { input: '', encoding: 'utf8' });
  assert.deepEqual(JSON.parse(ready), { type: 'ready', version: 1 });
  const browser = await chromium.launch({
    ...(process.env.HOST_VIEW_BROWSER ? { executablePath: process.env.HOST_VIEW_BROWSER } : {}),
  });
  try {
    const page = await browser.newPage({ viewport: { width: 720, height: 500 } });
    await page.setContent('<style>.host { color: rgb(2, 3, 4); }</style><p class="host panel">Host content</p><main id="plugin"></main>');
    await page.addScriptTag({ path: renderer });
    const rejected = await page.evaluate(() => {
      const { prepareHtmlView } = globalThis.TikToolsHostView;
      return [
        ['<script>not allowed</script>', ''],
        ['<button onclick="not allowed">Bad</button>', ''],
        ['<p>Bad</p>', '@import "https://example.invalid";'],
        ['<p>Bad</p>', 'p { position: fixed }'],
      ].map(([html, css]) => {
        try { prepareHtmlView(document.createElement('div'), html, css); return false; }
        catch { return true; }
      });
    });
    assert.deepEqual(rejected, [true, true, true, true]);
    const source = mode === 'html'
      ? await page.evaluate(script => globalThis.TikToolsHostView.buildHtmlGuest(script), script)
      : script;
    const sourcePath = join(temp, 'guest.js');
    await writeFile(sourcePath, source);
    const child = spawn(driver, [launcher, sourcePath], { env: {}, stdio: ['pipe', 'pipe', 'inherit'] });
    const exited = once(child, 'exit');
    void exited.catch(() => {});
    // Install an error listener for a write after an unexpected worker exit.
    child.stdin.on('error', () => {});
    const lines = createInterface({ input: child.stdout });
    const replies = lines[Symbol.asyncIterator]();
    const timeout = setTimeout(() => { lines.close(); child.kill(); }, 15_000);
    try {
      const read = async () => {
        const { done, value } = await replies.next();
        assert.equal(done, false, 'sandboxed worker closed without a response');
        return JSON.parse(value);
      };
      const initial = await read();
      if (mode === 'vue-built') assert.equal(initial.html, html);
      await page.evaluate(({ markup, css }) => {
        globalThis.pluginView = globalThis.TikToolsHostView.prepareHtmlView(document.querySelector('#plugin'), markup, css);
      }, { markup: html ?? initial.html, css });
      let pending = Promise.resolve();
      await page.exposeFunction('sendPluginEvent', event => {
        const job = pending.then(() => {
          child.stdin.write(JSON.stringify(event) + '\n');
          return read();
        });
        pending = job.then(() => {}, () => {});
        return job;
      });
      await page.evaluate(reply => {
        const view = globalThis.pluginView;
        const send = async event => view.apply(await globalThis.sendPluginEvent(event), send);
        view.apply(reply, send);
      }, initial);
      // Closed shadow roots deliberately do not support Playwright's shadow
      // selectors. Use actual keyboard interaction and read public host state.
      assert.equal(await page.locator('#plugin').evaluate(el => el.shadowRoot), null);
      assert.equal(await page.locator('iframe').count(), 0);
      const cdp = await page.context().newCDPSession(page);
      await cdp.send('DOM.enable');
      await cdp.send('CSS.enable');
      const { root } = await cdp.send('DOM.getDocument', { depth: -1, pierce: true });
      const findPanel = node => {
        if (node.localName === 'section' && node.attributes?.includes('panel')) return node;
        for (const child of [...(node.children ?? []), ...(node.shadowRoots ?? [])]) {
          const match = findPanel(child);
          if (match) return match;
        }
      };
      const panel = findPanel(root);
      assert.ok(panel, 'plugin markup exists in the isolated subtree');
      const { computedStyle } = await cdp.send('CSS.getComputedStyleForNode', { nodeId: panel.nodeId });
      assert.equal(computedStyle.find(style => style.name === 'background-color')?.value, 'rgb(21, 40, 60)');
      await page.keyboard.press('Tab');
      await page.keyboard.type('Demo');
      await page.keyboard.press('Tab');
      await page.keyboard.press('End');
      await page.keyboard.press('Tab');
      await page.keyboard.press('Enter');
      assert.equal(await page.locator('.host').evaluate(el => getComputedStyle(el).color), 'rgb(2, 3, 4)');
      // Drive a final event via the same serialized bridge and inspect the
      // resulting worker state. A browser-only stub cannot pass this.
      const result = await page.evaluate(() => globalThis.sendPluginEvent({ id: 'preview', type: 'click' }));
      assert.deepEqual(result.patches, [{ id: 'summary', text: 'Demo · 100% · 2' }]);
      await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: false });
      await page.keyboard.press('Tab');
      if (process.env.HOST_VIEW_SCREENSHOT) await page.screenshot({ path: process.env.HOST_VIEW_SCREENSHOT });
      child.stdin.end();
      assert.deepEqual(await exited, [0, null]);
      console.log('PASS: HTML/CSS in Chromium; keyboard, form state and clicks round-trip to sandboxed rquickjs without an iframe');
    } finally {
      clearTimeout(timeout);
      lines.close();
      child.kill();
    }
  } finally { await browser.close(); }
} finally { await rm(temp, { recursive: true, force: true }); }
