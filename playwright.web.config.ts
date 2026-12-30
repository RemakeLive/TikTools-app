import { chromiumLaunch } from './playwright.shared.ts';
import { defineConfig } from '@playwright/test';

const backend = 'http://127.0.0.1:4180';

/** Exercise the built real web app against a disposable RemakeBackend instance. */
export default defineConfig({
  testDir: './tests/web-browser',
  globalSetup: './scripts/e2e/web-app-backend.ts',
  fullyParallel: false,
  workers: 1,
  use: {
    baseURL: 'http://127.0.0.1:4175',
    reducedMotion: 'reduce',
    launchOptions: chromiumLaunch(),
  },
  webServer: [
    {
      command: [
        'bun x --no-install vite build --config src/web/demo/vite.config.ts --outDir ../../../dist/web-e2e/demo',
        '&&',
        `VITE_TIKTOOLS_WEB_BACKEND=${backend}`,
        `VITE_TIKTOOLS_WEB_OVERLAY=${backend}`,
        'bun x --no-install vite build --config src/web/web-app/vite.config.ts --outDir ../../../dist/web-e2e/app',
        '&&',
        'bun scripts/e2e/web-app-site.ts',
      ].join(' '),
      url: 'http://127.0.0.1:4175/remakelive-studio/app/',
      reuseExistingServer: false,
    },
  ],
});
