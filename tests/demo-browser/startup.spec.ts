import { expect, test } from '@playwright/test';
import { loginCopy } from '../../src/web/demo/login-copy.ts';

const entry = '/remakelive-studio/demo/?locale=en';
const copy = loginCopy.en;

test('the welcome opens a single workspace menu without asking for credentials', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(entry);
  const dialog = page.getByRole('dialog', { name: copy.title });
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('input[type="password"],input[type="email"]')).toHaveCount(0);
  await dialog.getByRole('button', { name: copy.tryDemo }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('.connections-platforms__nav')).toHaveCount(0);
  const providers = page.getByRole('link', { name: 'View providers' });
  await expect(providers).toHaveAttribute('href', '../en/user/live/connections.html#providers');
  await expect(page.locator('.app-menu-bar .demo-toolbar__open-app')).toBeVisible();
  await expect(page.locator('.app-menu-bar__title, .demo-toolbar__brand')).toHaveCount(0);
  await expect(page.locator('.demo-dock')).toBeHidden();
  expect(errors).toEqual([]);
});

test('visitors can hide the prompt across visits and restore it in settings', async ({ page }) => {
  await page.goto(entry);
  const dialog = page.getByRole('dialog', { name: copy.title });
  await dialog.getByText(copy.skip).click();
  await dialog.getByRole('button', { name: copy.tryDemo }).click();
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

test('a new demo starts without an installed overlay or unsolicited alerts', async ({ page }) => {
  await page.goto(entry);
  await page.getByRole('button', { name: copy.tryDemo }).click();
  await page.locator('.demo-dock__trigger').click();
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Pause', exact: true }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Open overlay preview' })).toHaveCount(0);
  await expect(page.getByTestId('demo-playback-alert')).toHaveCount(0);
});

for (const width of [390, 1440]) {
  test(`one provider keeps the connection and fictional directory usable at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 814 });
    await page.goto(entry + '&scenario=connection');
    const form = page.locator('.connections-page__live');
    const explorer = page.locator('.connections-page__explorer');
    await expect(form.getByRole('heading', { name: 'TikTok LIVE' })).toBeVisible();
    await expect(form.getByRole('link', { name: 'View providers' })).toBeVisible();
    await expect(page.locator('.app-status-bar [data-live-connection-summary]')).toHaveCount(0);
    await expect(page.locator('.connections-page__top > .connections-page__platforms')).toHaveCount(0);
    await explorer.getByRole('button', { name: 'Explore', exact: true }).click();
    const search = explorer.getByRole('searchbox');
    await expect(explorer.getByText('@luna', { exact: true })).toBeVisible();
    await search.fill('@milo');
    await expect(explorer.getByText('@luna', { exact: true })).toHaveCount(0);
    await expect(explorer.getByText('@milo', { exact: true })).toBeVisible();
    const pageRoot = page.locator('.connections-page');
    expect(await pageRoot.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    const toolbar = page.locator('.demo-toolbar');
    expect(await toolbar.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    await explorer.getByRole('button', { name: 'Connect @milo', exact: true }).click();
    await expect(page.locator('.app-status-bar')).toContainText('@milo');
  });
}

test('the explicit account example keeps its fictional plan without opening web access', async ({ page }) => {
  await page.goto(entry + '&scenario=settings');
  await page.getByRole('tab', { name: 'Account & Cloud', exact: true }).click();
  await expect(page.locator('[data-guide="account-plan"]')).toBeVisible();
  await expect(page.locator('.demo-app-access')).toHaveCount(0);
});

test('practice backups and real account access stay separate in Settings', async ({ page }) => {
  await page.goto(entry + '&scenario=settings');
  await page.getByRole('tab', { name: 'Account & Cloud', exact: true }).click();
  const workspace = page.locator('[data-guide-scope="account"]');
  await expect(workspace.getByText(copy.practice)).toBeVisible();
  await expect(workspace.getByText('Signed in', { exact: true })).toHaveCount(0);
  await expect(workspace.getByRole('button', { name: copy.save })).toBeVisible();
  await workspace.getByRole('button', { name: 'Sign in', exact: true }).click();
  const access = page.locator('iframe.demo-app-access');
  await expect(access).toHaveAttribute('src', /\/app\/\?.*entry=login/);
  await expect(page.locator('input[type=email]')).toHaveCount(0);
});
