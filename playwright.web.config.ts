import { defineConfig } from '@playwright/test';

const backend = 'http://127.0.0.1:4180';

/** Exercise the built real web app against a loopback RemakeBackend mock. */
export default defineConfig({
  testDir: './tests/web-browser',
  fullyParallel: false,
  workers: 1,
  use: {
    baseURL: 'http://127.0.0.1:4175',
    reducedMotion: 'reduce',
    launchOptions: {
      ...(process.env.TIKTOOLS_TEST_CHROMIUM ? { executablePath: process.env.TIKTOOLS_TEST_CHROMIUM } : {}),
    },
  },
  webServer: [
    {
      command: 'bun scripts/e2e/web-app-backend.ts',
      url: `${backend}/health`,
      reuseExistingServer: false,
    },
    {
      command: [
        `VITE_TIKTOOLS_WEB_BACKEND=${backend}`,
        `VITE_TIKTOOLS_WEB_LIVE=${backend}`,
        `VITE_TIKTOOLS_WEB_OVERLAY=${backend}`,
        'bun x --no-install vite build --config src/web/web-app/vite.config.ts',
        '&&',
        `VITE_TIKTOOLS_WEB_BACKEND=${backend}`,
        `VITE_TIKTOOLS_WEB_LIVE=${backend}`,
        `VITE_TIKTOOLS_WEB_OVERLAY=${backend}`,
        'bun x --no-install vite preview --config src/web/web-app/vite.config.ts --host 127.0.0.1 --port 4175 --strictPort',
      ].join(' '),
      url: 'http://127.0.0.1:4175/TikTools-app/app/',
      reuseExistingServer: false,
    },
  ],
});
