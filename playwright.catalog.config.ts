import { defineConfig } from '@playwright/test';
import app from './playwright.config.ts';

export default defineConfig(app, {
  testDir: './manual/catalog',
  testMatch: 'frame.browser.ts',
});
