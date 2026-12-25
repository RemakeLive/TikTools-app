import { defineConfig } from '@playwright/test';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  testDir: '..',
  testMatch: ['**/host-view/local-cutover.spec.ts', '**/e2e/plugin-webview.spec.ts'],
  workers: 1,
  use: { baseURL: 'http://127.0.0.1:3317', browserName: 'chromium', reducedMotion: 'reduce' },
  webServer: {
    command: 'bun x --no-install vite --mode host-view-local --host 127.0.0.1 --port 3317 --strictPort',
    url: 'http://127.0.0.1:3317/',
    cwd: fileURLToPath(new URL('../..', import.meta.url)),
    reuseExistingServer: false,
    timeout: 30_000,
  },
  outputDir: '../../test-results/local-host-view',
});
