import { expect, test } from '@playwright/test';
import { loginCopy } from '../../src/web/demo/login-copy.ts';

const entry = '/TikTools-app/demo/?locale=en';
const copy = loginCopy.en;

test('signing in uses the fictional account and exposes the single provider guide', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(entry);
  const dialog = page.getByRole('dialog', { name: copy.title });
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('input[type="password"],input[type="email"]')).toHaveCount(0);
  await dialog.getByRole('button', { name: copy.signIn }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('.connections-platforms__nav')).toHaveCount(0);
  const providers = page.getByRole('link', { name: 'View providers' });
  await expect(providers).toHaveAttribute('href', '../en/user/live/connections.html#providers');
  await page.getByRole('link', { name: 'Settings', exact: true }).click();
  await page.getByRole('tab', { name: 'Account' }).click();
  await expect(page.getByRole('button', { name: 'Sign out', exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test('guest can hide the prompt across visits and restore it in settings', async ({ page }) => {
  await page.goto(entry);
  const dialog = page.getByRole('dialog', { name: copy.title });
  await dialog.getByText(copy.skip).click();
  await dialog.getByRole('button', { name: copy.guest }).click();
  await expect(dialog).toBeHidden();
  await page.goto(entry);
  const settings = page.getByRole('link', { name: 'Settings', exact: true });
  await expect(settings).toBeVisible();
  await expect(dialog).toHaveCount(0);
  await settings.click();
  await page.getByRole('tab', { name: 'Account' }).click();
  const signIn = page.getByRole('button', { name: 'Sign in', exact: true });
  await expect(signIn).toBeVisible();
  await page.reload();
  await expect(signIn).toBeVisible();
  await expect(dialog).toHaveCount(0);
  await page.getByRole('tab', { name: 'General' }).click();
  const prompt = page.getByRole('switch', { name: copy.setting });
  await expect(prompt).not.toBeChecked();
  await prompt.click();
  await expect(prompt).toBeChecked();
  await page.goto(entry);
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
});

test('a guest gets overlay events after installation without saving a rule', async ({ page }) => {
  await page.goto(entry);
  await page.getByRole('button', { name: copy.guest }).click();
  await page.getByRole('link', { name: 'Plugins', exact: true }).click();
  await page.getByRole('tab', { name: /browse|explore|discover/i }).first().click();
  await page.getByRole('searchbox').first().fill('Overlay');
  await page.getByText('Stage Alerts', { exact: true }).click();
  await page.getByRole('button', { name: /review and install/i }).click();
  await page.getByRole('button', { name: 'Install', exact: true }).click();

  const editor = page.frameLocator('iframe[title="Configure alerts"]');
  await editor.getByRole('textbox', { name: 'Message' }).press('Escape');
  await page.getByRole('button', { name: 'Open overlay preview' }).click();
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(page.getByTestId('demo-playback-alert')).toContainText('Sofía sent Rose!', { timeout: 15000 });
  const output = page.getByTestId('demo-overlay-alert').locator('iframe').contentFrame();
  await expect(output.locator('[data-stage="gift"]')).toContainText('Sofía sent Rose!');
});
