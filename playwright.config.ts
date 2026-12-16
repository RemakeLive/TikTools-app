import { defineConfig, devices } from '@playwright/test';
import { frontendE2eOutput } from './scripts/lib/frontend-e2e-path.ts';

const webPort = Number(process.env.TIKTOOLS_WEB_PORT ?? 3000);
const baseURL = `http://127.0.0.1:${webPort}`;
const useBuiltApp = process.env.TIKTOOLS_E2E_BUILT_APP === '1';

/**
 * Browser-level E2E for the Vite/Vue SPA in Chromium.
 *
 * Playwright never drives the Wry shell: native behavior stays covered by
 * Rust tests, while these specs exercise the frontend against a fake host
 * installed at the exact `window.ipc` boundary
 * (`tests/e2e/fixtures/tiktools-host.ts`).
 *
 * Docs: `docs/content/en/developer/testing.md`.
 */
const e2eWorkers = Number(process.env.TIKTOOLS_E2E_WORKERS ?? 2);
if (!Number.isInteger(e2eWorkers) || e2eWorkers < 1) throw new Error('TIKTOOLS_E2E_WORKERS must be a positive integer.');

export default defineConfig({
  testDir: './tests/e2e',

  // Tests are parallel by default (each installs its own fake host on its
  // own page); the lifecycle spec's two tests serialize with each other via
  // test.describe.serial, but the other worker still runs concurrently —
  // its heap readings are recorded, never asserted, so load only costs
  // noise. Default 2 workers fits the 12 CPU / 14 GiB machine; CI passes
  // --workers=3.
  fullyParallel: true,
  workers: e2eWorkers,
  ...(process.env.PLAYWRIGHT_JSON_OUTPUT_FILE ? { reporter: [['dot'], ['json']] } : {}),

  use: {
    baseURL,
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
    colorScheme: 'dark',
    // Screens, tabs and popups animate by default; most specs assert end states, so motion is opt-in per spec.
    reducedMotion: 'reduce',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },

  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1440, height: 900 },
        launchOptions: {
          // Headless Chromium otherwise takes LCD/hinting decisions from the
          // host fontconfig setup. Pin them so the self-hosted e2e fonts rasterize
          // the same way on a developer machine and on the Ubuntu runner.
          args: ['--disable-lcd-text', '--font-render-hinting=none'],
        },
      },
    },
  ],

  webServer: {
    command: useBuiltApp
      ? `bun x --no-install vite preview --host 127.0.0.1 --strictPort --port ${webPort} --outDir "${frontendE2eOutput}"`
      : 'bun scripts/task.ts serve',
    url: baseURL,
    reuseExistingServer: !useBuiltApp && process.env.TIKTOOLS_E2E_OWN_SERVER !== '1',
    timeout: 120_000,
  },

  expect: {
    toHaveScreenshot: {
      animations: 'disabled',
      caret: 'hide',
    },
  },
});
