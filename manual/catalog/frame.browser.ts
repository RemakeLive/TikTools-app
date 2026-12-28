import { PLUGIN_ID } from '../../tests/shared/index.ts';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import type { Route } from '@playwright/test';
import { expect, test } from '@playwright/test';

import type { Page } from '@playwright/test';

import { assertNoUnhandledCalls, emitPush, installFakeHost, openApp } from '../../tests/e2e/fixtures/tiktools-host.ts';
import {
  installPluginUiOverride, PLUGIN_FIXTURE_BASE,
} from '../../tests/e2e/fixtures/plugin-frame.ts';
import { webviewPageState } from '../../tests/e2e/fixtures/states.ts';
import { PLUGIN_PAGE_CLASSES } from '../../src/web/pages/plugin-page/ui/plugin-page-classes.ts';
import { BASE_PANEL_CLASSES } from '../../src/web/shared/ui/panel/base-panel-classes.ts';
import { SEL, PLUGIN_TITLE } from '../../tests/e2e/support/selectors.ts';
import { WAIT_MS } from '../../tests/e2e/support/timeouts.ts';

test('inline tab renders the real compiled SonicBoom bundle', async ({ page }) => {
  // Full production path with real assets: the compiled `ui/dist/` bundle
  // (external module + stylesheet, sandboxed opaque-origin frame) boots
  // through the real `PluginFrame` + `PluginWebviewHost` + control client
  // and renders the actual SonicBoom UI — not just an iframe element.
  const consoleCapture = await installFakeHost(page, webviewPageState());
  await installPluginUiOverride(page);
  await routeCompiledPluginUi(page);
  await openApp(page);

  const tab = page.getByRole('link', { name: PLUGIN_TITLE.tts });
  await expect(tab).toBeVisible();
  await tab.click();
  await expect(page.getByRole('heading', { name: PLUGIN_TITLE.tts }).first()).toBeVisible();

  const frame = page.frameLocator(SEL.pluginFrame);
  await expect(frame.getByLabel('Default voice')).toBeVisible({ timeout: WAIT_MS.long });
  await expect(frame.getByLabel('Audio output').first()).toBeVisible({ timeout: WAIT_MS.frame });
  await expect(frame.getByRole('button', { name: 'Play' })).toBeVisible();

  // The iframe fills the tab area instead of a fixed-height box.
  const frameBox = await page.locator(SEL.pluginFrame).boundingBox();
  expect(frameBox?.height).toBeGreaterThan(500);

  await assertNoUnhandledCalls(page);
  consoleCapture.assertClean();
});

test.describe('responsive plugin layout', () => {
  test.use({ viewport: { width: 800, height: 520 } });

  test('small viewport keeps bottom controls reachable via internal scroll', async ({
    page,
  }) => {
    await expectScrollableInlineUi(page);
  });

  test('very short viewport still reaches every control', async ({ page }) => {
    // 400px tall: far less than the plugin content. The frame keeps a
    // usable height and the plugin scroller exposes every control.
    await page.setViewportSize({ width: 800, height: 400 });
    await expectScrollableInlineUi(page, { minFrameHeight: 180 });
  });
});

async function expectScrollableInlineUi(
  page: Page,
  options: { minFrameHeight?: number } = {},
): Promise<void> {
  const consoleCapture = await installFakeHost(page, webviewPageState());
  await installPluginUiOverride(page);
  await routeCompiledPluginUi(page);
  await openApp(page);

  // Narrow windows collapse navigation into the sidebar drawer; the native shell menu opens it.
  await emitPush(page, { type: 'shell-menu-action', id: 'toggle-sidebar' });
  const tab = page.getByRole('link', { name: PLUGIN_TITLE.tts });
  await expect(tab).toBeVisible();
  await tab.click();
  await expect(page.getByRole('heading', { name: PLUGIN_TITLE.tts }).first()).toBeVisible();

  const frame = page.frameLocator(SEL.pluginFrame);
  await expect(frame.getByLabel('Default voice')).toBeVisible({ timeout: WAIT_MS.long });

  // The plugin document is the single content scroller: at these sizes
  // the content overflows and must scroll instead of clipping.
  const metrics = await frame.locator('#app').evaluate((el) => {
    const style = getComputedStyle(el);
    return {
      scrollHeight: el.scrollHeight,
      clientHeight: el.clientHeight,
      scrollWidth: el.scrollWidth,
      clientWidth: el.clientWidth,
      overflowY: style.overflowY,
      boxSizing: style.boxSizing,
    };
  });
  expect(metrics.overflowY).toBe('auto');
  expect(metrics.boxSizing).toBe('border-box');
  expect(metrics.scrollHeight).toBeGreaterThan(metrics.clientHeight);
  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth + 1);

  // Bottom controls are reachable by scrolling inside the frame.
  const play = frame.getByRole('button', { name: 'Play' });
  await play.scrollIntoViewIfNeeded();
  await expect(play).toBeVisible();

  // The full scroll range is traversable: scrolling to the very bottom
  // lands at the maximum (no clipped strip swallows the end of the
  // content, which border-box + internal scroll guarantee together).
  await frame.locator('#app').evaluate((el) => {
    el.scrollTop = el.scrollHeight;
  });
  const bottom = await frame.locator('#app').evaluate((el) => ({ top: el.scrollTop, max: el.scrollHeight - el.clientHeight }));
  expect(bottom.max).toBeGreaterThan(0);
  expect(bottom.top).toBeGreaterThanOrEqual(bottom.max - 2);

  // The iframe keeps a usable height and still fills the tab area.
  const frameBox = await page.locator(SEL.pluginFrame).boundingBox();
  const scrollBox = await page.locator(`.${PLUGIN_PAGE_CLASSES.panelFill} .${BASE_PANEL_CLASSES.body}`).boundingBox();
  expect(frameBox?.height).toBeGreaterThan(options.minFrameHeight ?? 0);
  expect(Math.abs((frameBox?.height ?? 0) - (scrollBox?.height ?? 0))).toBeLessThan(40);

  await assertNoUnhandledCalls(page);
  consoleCapture.assertClean();
}

const staged = process.env.TIKTOOLS_STAGED_UI;
if (!staged) throw new Error('Run bun scripts/dev/test-plugin-frame.ts to stage the plugin');
const COMPILED_UI_DIST = resolve(staged);

const COMPILED_UI_MIME: Record<string, string> = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

/**
 * Serves the REAL compiled SonicBoom bundle (`plugins/sonicboom/ui/dist/`,
 * `bun scripts/dev/test-plugin-frame.ts` first) at the `__TIKTOOLS_PLUGIN_UI_BASE__`
 * override, so the inline tab renders production assets end to end. Every
 * response carries `Access-Control-Allow-Origin: *`, as the production
 * asset server must (pinned by the Rust header tests). The production CSP
 * header is deliberately NOT reproduced here: its `tiktools-plugin:`
 * sources can never match this suite's `http://127.0.0.1` origin, so
 * sending it would block loads that production allows.
 */
export async function routeCompiledPluginUi(
  page: Page,
  pluginId = PLUGIN_ID.sonicboomServer,
): Promise<void> {
  const index = join(COMPILED_UI_DIST, 'index.html');
  if (!existsSync(index)) {
    throw new Error(
      `Compiled plugin UI missing at ${COMPILED_UI_DIST} — clone plugins-example-tiktools beside RemakeLive Studio ` +
      `(or set TIKTOOLS_PLUGINS_REPO) and run \`bun scripts/dev/test-plugin-frame.ts\` from RemakeLive Studio.`,
    );
  }
  const prefix = `${PLUGIN_FIXTURE_BASE}${pluginId}/`;
  await page.route(
    (url) => url.pathname.startsWith(prefix),
    async (route: Route) => {
      const pathname = new URL(route.request().url()).pathname;
      const relative = decodeURIComponent(pathname.slice(prefix.length));
      const file = resolve(COMPILED_UI_DIST, ...relative.split('/'));
      if (!file.startsWith(COMPILED_UI_DIST + sep) || !existsSync(file)) {
        await route.fulfill({
          status: 404,
          contentType: 'text/plain',
          headers: { 'access-control-allow-origin': '*' },
          body: 'compiled plugin asset not found',
        });
        return;
      }
      const dot = file.lastIndexOf('.');
      const contentType =
        dot >= 0
          ? (COMPILED_UI_MIME[file.slice(dot)] ?? 'application/octet-stream')
          : 'application/octet-stream';
      await route.fulfill({
        status: 200,
        contentType,
        headers: { 'access-control-allow-origin': '*' },
        body: readFileSync(file),
      });
    },
  );
}
