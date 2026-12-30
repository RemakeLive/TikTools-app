import { chromiumLaunch } from './playwright.shared.ts';
import { defineConfig } from '@playwright/test';
import app from './playwright.config.ts';

const port = Number(process.env.TIKTOOLS_MANAGER_TEST_PORT ?? 3910);
const url = `http://127.0.0.1:${port}`;

export default defineConfig({
  ...app,
  testMatch: 'manager-frame.spec.ts',
  use: { ...app.use, baseURL: url },
  projects: [{
    name: 'chromium',
    use: {
      launchOptions: chromiumLaunch(),
    },
  }],
  webServer: {
    command: `bun x --no-install vite --mode manager-test --port ${port} --strictPort`,
    url,
    reuseExistingServer: !process.env.CI,
  },
});
