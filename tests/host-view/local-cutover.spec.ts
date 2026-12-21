import { expect, test } from '@playwright/test';
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';

import { baseHostState, installFakeHost, openApp } from '../e2e/fixtures/tiktools-host.ts';
import manifest from './web-api-lab/plugin.json' with { type: 'json' };

const pluginId = manifest.id;
const fixturePage = manifest.ui.pages[0]!;
const title = fixturePage.title;
const modes = ['legacy-v3', 'declarative', 'webview'] as const;

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error('Missing local fixture environment: ' + name);
  return value;
}

for (const mode of modes) {
  test(`opt-in host view replaces the ${mode} page in the real app route`, async ({ page }, testInfo) => {
    const state = baseHostState();
    if (mode === 'legacy-v3') {
      state.automationSnapshot.pluginPages = [{
        ...fixturePage, pluginId, source: { kind: 'plugin', pluginId },
        sections: [{ kind: 'text', text: { ...title, default: 'Old page baseline' } }],
      }];
    } else {
      state.automationSnapshot.pluginUis = [{
        pluginId, apiVersion: 1, mode,
        ...(mode === 'webview' ? { entry: manifest.ui.entry } : {}),
        pages: [{
          ...fixturePage,
          ...(mode === 'declarative' ? { body: { type: 'stack', children: [{ type: 'text', text: { ...title, default: 'Old page baseline' } }] } } : {}),
        }],
      }];
    }
    await installFakeHost(page, state);
    const renderer = await readFile(required('LOCAL_HOST_VIEW_RENDERER'), 'utf8');
    const html = await readFile(new URL('./web-api-lab/ui/index.html', import.meta.url), 'utf8');
    const css = await readFile(new URL('./web-api-lab/ui/style.css', import.meta.url), 'utf8');
    const script = await readFile(new URL('./web-api-lab/ui/script.js', import.meta.url), 'utf8');
    const staging = await mkdtemp(join(tmpdir(), 'host-view-cutover-'));
    let child: ChildProcessWithoutNullStreams | undefined;
    let exited: Promise<unknown> | undefined;
    try {
      // Expose only the bound test process, never a generic process launcher or
      // filesystem API. The native packaged app is not using this test bridge.
      await page.exposeFunction('openLocalFixture', async (source: string) => {
        if (child) throw new Error('Fixture already open');
        const sourcePath = join(staging, 'guest.js');
        await writeFile(sourcePath, source);
        child = spawn(required('LOCAL_HOST_VIEW_DRIVER'), [required('LOCAL_HOST_VIEW_WORKER'), sourcePath], { env: {} });
        const running = child;
        running.stderr.resume();
        running.stdin.on('error', () => {});
        exited = once(running, 'exit');
        void exited.catch(() => {});
        const output = createInterface({ input: running.stdout })[Symbol.asyncIterator]();
        const next = async () => {
          const line = await output.next();
          if (line.done) throw new Error('Worker ended without a response');
          return JSON.parse(line.value) as unknown;
        };
        let pending = Promise.resolve<unknown>(undefined);
        await page.exposeFunction('sendLocalFixture', (event: unknown) => {
          const reply = pending.then(() => {
            running.stdin.write(JSON.stringify(event) + '\n');
            return next();
          });
          pending = reply.catch(() => {});
          return reply;
        });
        return next();
      });
      await page.exposeFunction('closeLocalFixture', async () => {
        child?.stdin.end();
        return exited;
      });
      await page.addInitScript({ content: renderer });
      await page.addInitScript(({ html, css, script, pluginId, pageId }) => {
        type Send = (event: unknown) => void;
        const globals = window as unknown as {
          TikToolsHostView: {
            prepareHtmlView(root: HTMLElement, html: string, css: string): { apply(reply: unknown, send: Send): void };
            buildHtmlGuest(script: string): string;
          };
          openLocalFixture(source: string): Promise<unknown>;
          sendLocalFixture(event: unknown): Promise<unknown>;
          closeLocalFixture(): Promise<unknown>;
        };
        window.__TIKTOOLS_LOCAL_PLUGIN_VIEW__ = {
          pluginId, pageId,
          view: {
            mount(root) {
              const sdk = globals.TikToolsHostView;
              const panel = sdk.prepareHtmlView(root, html, css);
              let live = true;
              const send: Send = event => {
                void globals.sendLocalFixture(event).then(reply => { if (live) panel.apply(reply, send); });
              };
              const initial = globals.openLocalFixture(sdk.buildHtmlGuest(script));
              void initial.then(reply => { if (live) panel.apply(reply, send); });
              return () => {
                live = false;
                void initial.then(() => globals.closeLocalFixture());
              };
            },
          },
        };
      }, { html, css, script, pluginId, pageId: fixturePage.id });

      await openApp(page, '/feed');
      await page.getByRole('link', { name: fixturePage.title.default }).click();
      const view = page.getByTestId('local-plugin-host-view');
      await expect(view).toBeVisible();
      await expect(page.locator('iframe.plugin-frame')).toHaveCount(0);
      // Closed roots are kept in the real implementation. CDP only observes
      // output; input is sent through Chromium keyboard events.
      const cdp = await page.context().newCDPSession(page);
      await cdp.send('DOM.enable');
      type Node = { nodeId: number; localName?: string; nodeValue?: string; attributes?: string[]; children?: Node[]; shadowRoots?: Node[] };
      async function node(tag: string, id: string): Promise<Node | undefined> {
        const result = await cdp.send('DOM.getDocument', { depth: -1, pierce: true }) as { root: Node };
        function find(current: Node): Node | undefined {
          if (current.localName === tag && current.attributes?.some((value, i, attrs) => i % 2 === 0 && value === 'id' && attrs[i + 1] === id)) return current;
          for (const child of [...(current.children ?? []), ...(current.shadowRoots ?? [])]) {
            const match = find(child);
            if (match) return match;
          }
        }
        return find(result.root);
      }
      const summary = async () => (await node('output', 'summary'))?.children?.map(child => child.nodeValue).join('');
      await expect.poll(summary).toBe('Ready to preview');
      const apiReport = async () => (await node('output', 'api-report'))?.children?.map(child => child.nodeValue).join('');
      const report = await apiReport();
      expect(report).toContain('JSON:ok');
      expect(report).toContain('Collections:ok');
      expect(report).toContain('Typed arrays:ok');
      expect(report).toContain('DOM facade:ok');
      expect(report).toContain('Promise constructor:ok');
      expect(report).toContain('fetch:no');
      expect(report).toContain('localStorage:no');
      expect(report).toContain('Audio:no');
      await expect(page.getByText('Old page baseline')).toHaveCount(0);
      console.log(mode + ': ' + report);
      const profile = await node('input', 'profile');
      if (!profile) throw new Error('Missing profile input');
      await cdp.send('DOM.focus', { nodeId: profile.nodeId });
      await page.keyboard.type('Demo');
      await expect.poll(summary).toBe('Demo');
      await page.keyboard.press('Tab');
      await page.keyboard.press('End');
      await expect.poll(summary).toBe('100%');
      await page.keyboard.press('Tab');
      await page.keyboard.press('Enter');
      await expect.poll(summary).toBe('Demo · 100% · 1');
      await page.screenshot({ path: testInfo.outputPath('cutover.png') });
      await page.getByRole('link', { name: /^live feed$/i }).click();
      await expect(view).toHaveCount(0);
      expect(await exited).toEqual([0, null]);
    } finally {
      child?.kill();
      await rm(staging, { recursive: true, force: true });
    }
  });
}

test('runs real browser APIs in the application-bundled integrated view', async ({ page }) => {
  const state = baseHostState();
  state.automationSnapshot.pluginUis = [{ ...manifest.ui, pluginId, renderMode: 'integrated' }];
  await installFakeHost(page, state);
  await page.addInitScript(() => { window.__TIKTOOLS_LOCAL_TRUSTED_LAB__ = true; });
  await openApp(page, '/feed');
  await page.getByRole('link', { name: title.default }).click();
  const lab = page.getByRole('region', { name: 'Integrated Web API Lab', exact: true });
  await expect(lab).toBeVisible();
  await expect(page.locator('iframe.plugin-frame')).toHaveCount(0);
  await page.getByRole('textbox', { name: 'Profile name' }).fill('Native DOM');
  await page.getByRole('slider', { name: 'Intensity' }).focus();
  await page.keyboard.press('End');
  await page.getByRole('button', { name: 'Preview profile' }).click();
  await expect(lab.getByText('Native DOM · 100% · 1')).toBeVisible();
  await page.getByRole('button', { name: 'Check browser APIs' }).click();
  const report = page.getByTestId('native-api-report');
  for (const api of ['DOMParser', 'URL', 'TextEncoder', 'Canvas', 'FormData', 'CustomEvent', 'AbortController', 'Promise', 'Timer', 'Animation frame']) {
    await expect(report).toContainText(api + ': OK');
  }
  await page.getByRole('link', { name: 'Live feed' }).click();
  await expect(lab).toHaveCount(0);
});

test('renders the isolated view with a warning when an integrated request is unverified', async ({ page }) => {
  const state = baseHostState();
  state.automationSnapshot.pluginUis = [{
    ...manifest.ui, pluginId, renderMode: 'integrated',
  }];
  await installFakeHost(page, state);
  await page.addInitScript(() => { window.__TIKTOOLS_PLUGIN_UI_BASE__ = '/__test-frame/'; });
  await page.route('**/__test-frame/**', route => route.fulfill({
    contentType: 'text/html', body: '<!doctype html><p>Isolated external view</p>',
  }));
  await openApp(page, '/feed');
  await page.getByRole('link', { name: title.default }).click();
  await expect(page.frameLocator('iframe.plugin-frame').getByText('Isolated external view')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Check browser APIs' })).toHaveCount(0);
  const info = page.getByRole('region', { name: 'Plugin rendering' });
  await expect(info).toContainText('Isolated (iframe)');
  await expect(info.getByRole('status')).toContainText('not verified for integrated mode');
  await expect(info.getByRole('alert')).toHaveCount(0);
});
