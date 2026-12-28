import { defineConfig } from '@playwright/test';

const demoWorkers = Number(process.env.TIKTOOLS_DEMO_WORKERS ?? 2);
if (!Number.isInteger(demoWorkers) || demoWorkers < 1) {
  throw new Error('TIKTOOLS_DEMO_WORKERS must be a positive integer.');
}

/** Exercise the built public demo, not the desktop IPC fixture. */
export default defineConfig({
  testDir: './tests/demo-browser',
  // Each demo test owns its Playwright context against a static preview.
  // fullyParallel splits long files such as showcase-interaction across workers.
  fullyParallel: true,
  workers: demoWorkers,
  use: {
    baseURL: 'http://127.0.0.1:4174',
    reducedMotion: 'no-preference',
    launchOptions: {
      ...(process.env.TIKTOOLS_TEST_CHROMIUM ? { executablePath: process.env.TIKTOOLS_TEST_CHROMIUM } : {}),
    },
  },
  webServer: {
    // Rebuild when dist/demo is missing or stale relative to HEAD; otherwise
    // preview the existing bundle (local reruns and optional CI prebuilds).
    command: [
      'bun scripts/ci/ensure-demo-preview.ts',
      '&&',
      'bun x --no-install vite preview --config src/web/demo/vite.config.ts --host 127.0.0.1 --port 4174 --strictPort',
    ].join(' '),
    url: 'http://127.0.0.1:4174/remakelive-studio/demo/',
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
