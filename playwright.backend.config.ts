import { defineConfig } from '@playwright/test';
import manager from './playwright.manager-package.config.ts';

export default defineConfig({
  testDir: './tests',
  testMatch: ['**/backend-e2e/*.spec.ts', '**/e2e/manager-package.spec.ts'],
  globalSetup: './tests/backend-e2e/setup.ts',
  workers: 1,
  retries: 0,
  outputDir: 'test-results/backend',
  use: { ...manager.use, screenshot: 'off', trace: 'off', video: 'off', serviceWorkers: 'block' },
});
