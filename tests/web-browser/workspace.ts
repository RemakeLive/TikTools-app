import { expect, type Page } from '@playwright/test';

export const entry = '/TikTools-app/app/?locale=en';

export async function signIn(page: Page, email = 'creator@example.test') {
  await page.goto(entry);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill('web-test-password');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('textbox', { name: 'Creator', exact: true })).toBeVisible();
}

export async function openTab(page: Page, name: string) {
  const menu = page.locator('.app-menu-bar [aria-controls="app-sidebar"]');
  await expect(menu).toBeVisible();
  if (await menu.getAttribute('aria-expanded') === 'false') await menu.click();
  await page.getByRole('link', { name, exact: true }).click();
}

export async function installStage(page: Page) {
  await openTab(page, 'Plugins');
  await page.locator('[data-plugin-id="tiktools.stage-alerts"]').getByRole('button', { name: /^(Install|Open)$/ }).click();
  await expect(page.locator('[data-stage-alerts]')).toBeVisible();
  await expect(page.locator('[data-overlay-url]')).toBeVisible();
}
