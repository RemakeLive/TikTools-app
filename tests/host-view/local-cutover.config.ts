import { defineConfig } from '@playwright/test';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  testDir: '.',
  testMatch: 'local-cutover.spec.ts',
  workers: 1,
  use: { baseURL: 'http://127.0.0.1:3317', browserName: 'chromium', reducedMotion: 'reduce' },
  webServer: process.env.LOCAL_HOST_VIEW_REUSE_SERVER === '1' ? undefined : {
    command: 'bun x --no-install vite --mode host-view-local --host 127.0.0.1 --port 3317 --strictPort',
    url: 'http://127.0.0.1:3317/',
    cwd: fileURLToPath(new URL('../..', import.meta.url)),
    reuseExistingServer: false,
    timeout: 30_000,
  },
  outputDir: '../../test-results/local-host-view',
});
