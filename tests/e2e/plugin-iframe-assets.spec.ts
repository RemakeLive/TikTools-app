/**
 * Plugin iframe asset loading: the production failure mode the inline
 * broker fixture cannot reproduce.
 *
 * The built plugin bundle reaches the frame as external module scripts
 * and stylesheets, and the production frame is `sandbox="allow-scripts"`
 * (opaque origin). Strict engines CORS-check those subresources — the
 * blank production iframe was exactly this: 200 responses without
 * `Access-Control-Allow-Origin`, rejected as `Origin null`. These specs
 * pin the requirement from the browser side (assets must be CORS-readable
 * by the opaque-origin document);
 * the Rust asset-server header tests pin
 * the production server that meets it.
 */
import { expect, test } from '@playwright/test';

import { PLUGIN_EXTERNAL_BASE, routeExternalAssetFixture } from './fixtures/plugin-frame.ts';
import { WAIT_MS } from './support/timeouts.ts';

test('external module and stylesheet load in the sandboxed frame with CORS', async ({
  page,
}) => {
  await routeExternalAssetFixture(page, { withCors: true });
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => {
    errors.push(error instanceof Error ? error.message : String(error));
  });

  await page.goto(`${PLUGIN_EXTERNAL_BASE}harness.html`);
  const frame = page.frameLocator('#plugin-frame');
  await expect(frame.locator('#external')).toHaveText('external-js-ok', { timeout: WAIT_MS.frame });
  await expect(frame.locator('#external')).toHaveCSS('color', 'rgb(1, 2, 3)');

  expect(errors).toEqual([]);
});

test('external module is blocked in the sandboxed frame without CORS', async ({ page }) => {
  // Negative control for the spec above: the same document served with a
  // non-matching CORS origin reproduces the production blank iframe — the
  // module never runs (marker stays pending) and the console reports an
  // `Origin null` CORS block. This proves the positive spec actually
  // exercises the CORS behavior rather than passing regardless of headers.
  await routeExternalAssetFixture(page, { withCors: false });
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });

  await page.goto(`${PLUGIN_EXTERNAL_BASE}harness.html`);
  // Poll the collector attached above (the block may already have fired
  // before a post-navigation listener could subscribe).
  await expect
    .poll(() => errors.filter((text) => /cors/i.test(text)).length, { timeout: WAIT_MS.frame })
    .toBeGreaterThan(0);
  const frame = page.frameLocator('#plugin-frame');
  await expect(frame.locator('#external')).toHaveText('(pending)');
});
