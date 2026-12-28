import { expect, type Page } from '@playwright/test';

export const entry = '/remakelive-studio/app/?locale=en';

export async function signIn(page: Page, email = 'creator@example.test') {
  await page.goto(entry);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill('web-test-password');
  const login = page.waitForResponse(response =>
    response.request().method() === 'POST' && new URL(response.url()).pathname === '/v1/session');
  await page.getByRole('button', { name: 'Sign in' }).click();
  expect((await login).status()).toBe(200);
  await expect(page.getByRole('textbox', { name: 'Creator', exact: true })).toBeVisible();
}

// The disposable backend accepts ten sign-ins per minute across all accounts.
// Reuse a login only in controller tabs. Never seed browser sources or other frames.
export function createControllerLogin() {
  let session: {
    token: string;
    expiry: string;
  } | undefined;
  return async (page: Page) => {
    if (!session) {
      await signIn(page);
      session = await page.evaluate(() => {
        const token = sessionStorage.getItem('tiktools-web-session');
        const expiry = sessionStorage.getItem('tiktools-web-session-expiry');
        if (!token || !expiry) throw new Error('Controller login was not stored');
        return { token, expiry };
      });
      return;
    }
    await page.goto(entry);
    await page.evaluate(({ token, expiry }) => {
      sessionStorage.setItem('tiktools-web-session', token);
      sessionStorage.setItem('tiktools-web-session-expiry', expiry);
    }, session);
    await page.reload();
    await expect(page.getByRole('textbox', { name: 'Creator', exact: true })).toBeVisible();
  };
}

// Sign-out, account changes and concurrent session tests must keep their own login.
export const openController = createControllerLogin();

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
  await expect(page.locator('[data-overlay-url]')).toBeAttached();
  await expect(page.locator('[data-overlay-url]')).toBeHidden();
  await expect(page.getByRole('tab', { name: 'Preview' })).toHaveAttribute('aria-selected', 'true');
}

export async function openStageSource(page: Page) {
  const toggle = page.getByRole('button', { name: 'OBS browser source' });
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
}

export function stageProject(page: Page) {
  return page.getByRole('combobox', { name: 'Overlay projects' });
}

export async function selectStageProject(page: Page, name: string | RegExp) {
  await stageProject(page).click();
  await page.getByRole('option', { name, exact: true }).click();
}

export async function newStageProject(page: Page, kind: 'New 3D card' | 'New caption' = 'New 3D card') {
  await page.locator('[data-guide="stage-projects"]').getByRole('button', { name: 'New', exact: true }).click();
  await page.getByRole('menuitem', { name: kind }).click();
}

export async function installEngine(page: Page, id: 'tts' | 'moderation') {
  await openTab(page, 'Plugins');
  await page.locator('[data-plugin-id="' + id + '"]').getByRole('button', { name: /^(Install|Open)$/ }).click();
  const dialog = page.locator('[data-inference="' + id + '"]');
  await expect(dialog).toContainText('Optional model');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
}
