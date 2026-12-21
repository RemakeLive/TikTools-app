import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: '.',
  testMatch: 'local-cutover.spec.ts',
  workers: 1,
  use: { baseURL: 'http://127.0.0.1:3317', browserName: 'chromium', reducedMotion: 'reduce' },
  outputDir: '../../test-results/local-host-view',
});
