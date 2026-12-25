import { defineConfig } from '@playwright/test';

/** Uses the loopback package server and demo Vite server described in manual/manager.md. */
export default defineConfig({
  testDir: './tests/e2e',
  testMatch: 'manager-package.spec.ts',
  use: {
    baseURL: 'http://127.0.0.1:4174',
    viewport: { width: 1280, height: 900 },
    reducedMotion: 'reduce',
    launchOptions: { executablePath: process.env.TIKTOOLS_TEST_CHROMIUM },
  },
});
