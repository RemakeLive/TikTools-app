import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { isAbsolute, join } from 'node:path';
import { createInterface } from 'node:readline';
import { chromium, expect } from '@playwright/test';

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
try {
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
    const child = spawn(driver, [worker, sourcePath], { env: {}, stdio: ['pipe', 'pipe', 'inherit'] });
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
      // Read the rendered output rather than injecting a click through the
      // bridge: this checks both the browser event and the applied reply.
      const summaryText = async () => {
        const { root } = await cdp.send('DOM.getDocument', { depth: -1, pierce: true });
        const output = findPanel(root)?.children?.find(node => node.localName === 'form')
          ?.children?.find(node => node.localName === 'output');
        return output?.children?.map(node => node.nodeValue).join('');
      };
      await expect.poll(summaryText).toBe('Ready to preview');
      await page.keyboard.press('Tab');
      await page.keyboard.type('Demo');
      await expect.poll(summaryText).toBe('Demo');
      await page.keyboard.press('Tab');
      await page.keyboard.press('End');
      await expect.poll(summaryText).toBe('100%');
      await page.keyboard.press('Tab');
      await page.keyboard.press('Enter');
      await expect.poll(summaryText).toBe('Demo · 100% · 1');
      await page.keyboard.press('Enter');
      await expect.poll(summaryText).toBe('Demo · 100% · 2');
      assert.equal(await page.locator('.host').evaluate(el => getComputedStyle(el).color), 'rgb(2, 3, 4)');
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
