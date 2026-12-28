import { existsSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { expect, test } from '@playwright/test';
import { demoTestId } from '../../src/web/demo/test-ids.ts';
import { frontendE2eOutput } from '../../scripts/lib/frontend-e2e-path.ts';
import { defined } from '../shared/index.ts';

const root = resolve(import.meta.dirname, '../..');
const frontendDirectory = existsSync(join(frontendE2eOutput, 'index.html'))
  ? frontendE2eOutput
  : resolve(root, 'dist/web');

// Moved from the documentation suite (now in RemakeLive/remakelive-studio-site): this
// regression needs the real frontend bundle, so it stays with the app E2E.
test('existing frontend without native IPC fails explicitly and never falls back to the demo', async ({ page, baseURL }) => {
  test.skip(!existsSync(join(frontendDirectory, 'index.html')), 'frontend bundle not built (run the built-app e2e mode)');
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const requests: string[] = [];
  page.on('request', (request) => requests.push(request.url()));
  const origin = new URL(defined(baseURL, 'e2e baseURL')).origin;
  const entryURL = new URL('native-entry-review.html', defined(baseURL, 'e2e baseURL')).href;
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.href === entryURL) return route.fulfill({ path: join(frontendDirectory, 'index.html'), contentType: 'text/html' });
    if (url.origin === origin && url.pathname.startsWith('/assets/')) {
      const file = resolve(frontendDirectory, `.${url.pathname}`);
      expect(file.startsWith(resolve(frontendDirectory, 'assets') + sep)).toBe(true);
      const extension = file.split('.').at(-1);
      return route.fulfill({ path: file, contentType: extension === 'js' ? 'text/javascript' : extension === 'css' ? 'text/css' : 'image/svg+xml' });
    }
    return route.abort();
  });
  await page.goto(entryURL);
  await expect.poll(() => errors.some((error) => /native IPC bridge is unavailable/.test(error))).toBe(true);
  expect(await page.evaluate(() => Object.hasOwn(window, 'ipc'))).toBe(false);
  expect(await page.evaluate(() => Object.hasOwn(window, '__TIKTOOLS_E2E_STATE__'))).toBe(false);
  await expect(page.getByTestId(demoTestId.reset)).toHaveCount(0);
  expect(requests.some((url) => url.includes('/demo/'))).toBe(false);
});
