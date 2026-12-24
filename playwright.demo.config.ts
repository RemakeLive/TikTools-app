import { defineConfig } from '@playwright/test';

/** Exercise the built public demo, not the desktop IPC fixture. */
export default defineConfig({
  testDir: './tests/demo-browser',
  use: {
    baseURL: 'http://127.0.0.1:4174',
    reducedMotion: 'no-preference',
    launchOptions: {
      ...(process.env.TIKTOOLS_TEST_CHROMIUM ? { executablePath: process.env.TIKTOOLS_TEST_CHROMIUM } : {}),
    },
  },
  webServer: {
    command: 'bun scripts/task.ts demo build && bun x --no-install vite preview --config src/web/demo/vite.config.ts --host 127.0.0.1 --port 4174 --strictPort',
    url: 'http://127.0.0.1:4174/TikTools-app/demo/',
    reuseExistingServer: false,
  },
});
