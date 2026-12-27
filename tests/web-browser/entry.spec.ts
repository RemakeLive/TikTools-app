import { expect, test } from '@playwright/test';

const entry = '/TikTools-app/app/?locale=en';

test('the main web app has no fictional demo host or preloaded events', async ({ page }) => {
  await page.goto(entry);
  await expect(page.getByRole('heading', { name: 'TikTools web' })).toBeVisible();
  await expect(page.getByText('Fictional data')).toHaveCount(0);
  await expect(page.getByText('@demo_creator')).toHaveCount(0);
  await expect(page.getByText('Interactive demo')).toHaveCount(0);
  await expect(page.getByText('Luna')).toHaveCount(0);
  await expect(page.getByText('Sofía')).toHaveCount(0);
  await expect(page.getByText('Milo')).toHaveCount(0);
});

test('signed-in preferences persist and LIVE shows an honest empty state', async ({ page }) => {
  await page.goto(entry);
  await page.getByLabel('Email').fill('creator@example.test');
  await page.getByLabel('Password').fill('web-test-password');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { name: 'Preferences' })).toBeVisible();
  await expect(page.locator('[data-live-empty]')).toHaveText('No LIVE channel is connected.');
  await page.getByRole('radio', { name: 'Dark' }).click();
  await page.getByRole('button', { name: 'Save preferences' }).click();
  await expect(page.getByRole('status', { name: 'TikTools web' })).toHaveText('Preferences saved to RemakeBackend.');
  await page.reload();
  await expect(page.getByRole('radio', { name: 'Dark' })).toBeChecked();
  await expect(page.getByText('preferences · r')).toBeVisible();
});
