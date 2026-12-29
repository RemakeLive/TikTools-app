import { expect, test } from '@playwright/test';
import { unzipSync } from 'fflate';
import { readFile } from 'node:fs/promises';
import { verifiedAccount } from '../shared/hosted-account.ts';
import { openController, openTab } from './workspace.ts';

test('cloud documents only replace preferences after review and keep the saved revision', async ({ page }) => {
  await openController(page);
  await openTab(page, 'Settings');
  await page.getByRole('radio', { name: 'Dark' }).click();
  await page.getByRole('button', { name: 'Save preferences' }).click();
  await expect(page.getByRole('status', { name: 'RemakeLive Studio web' })).toContainText('Preferences saved');
  await page.getByRole('tab', { name: 'Account & Cloud' }).click();
  await page.getByRole('radio', { name: 'My documents' }).click();

  await test.step('search, reset and inspect a saved version without editing it', async () => {
    const search = page.getByRole('searchbox', { name: 'Search documents…' });
    await search.fill('unmatched-search');
    await page.getByRole('button', { name: 'Reset filters' }).click();
    await expect(search).toHaveValue('');
    await page.getByRole('combobox', { name: 'Sort' }).selectOption('size');
    await search.fill('PREF');
    await page.getByText('preferences · r').click();
    const preview = page.getByRole('dialog', { name: 'Preferences' });
    await expect(preview).toContainText('preferences/v1');
    await page.keyboard.press('Escape');
    await expect(preview).toHaveCount(0);
    await search.clear();
  });

  // Use the actual downloaded bytes and ensure they carry only the portable record.
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download preferences' }).click();
  const download = await pending;
  const buffer = await readFile(await download.path());
  const file = JSON.parse(buffer.toString());
  expect(file).toEqual({
    id: 'preferences', revision: expect.any(Number),
    document: { schema: 'preferences/v1', theme: 'dark', reduced_motion: expect.any(Boolean) },
  });

  await test.step('the ZIP includes exactly the same JSON for this revision', async () => {
    const archive = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download ZIP' }).click();
    const entries = unzipSync(await readFile(await (await archive).path()));
    expect(new TextDecoder().decode(entries[download.suggestedFilename()])).toBe(buffer.toString());
  });

  // Import on a phone. A review or dismissed dialog must not trigger a write.
  await page.setViewportSize({ width: 360, height: 720 });
  const panel = page.locator('[data-guide="account-documents"]');
  expect(await panel.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  let writes = 0;
  page.on('request', request => {
    if (request.method() === 'PUT' && request.url().endsWith('/v1/documents/preferences')) writes++;
  });
  await page.getByRole('button', { name: 'Import JSON' }).click();
  const dialog = page.getByRole('dialog', { name: 'Import JSON' });
  const upload = { name: download.suggestedFilename(), mimeType: 'application/json', buffer };
  await dialog.locator('input[type=file]').setInputFiles(upload);
  await expect(dialog.getByRole('button', { name: 'Download current version' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  expect(writes).toBe(0);

  await page.getByRole('button', { name: 'Import JSON' }).click();
  await dialog.locator('input[type=file]').setInputFiles(upload);
  await dialog.getByRole('button', { name: 'Replace in cloud' }).click();
  await expect(panel.getByText('Document saved to the cloud.')).toBeVisible();
  await expect(panel.getByText('preferences · r' + (file.revision + 1))).toBeVisible();
  expect(writes).toBe(1);
});

test('account plans show the active supporter grant and keep documents usable on mobile', async ({ page }) => {
  await openController(page);
  const oneDay = 24 * 60 * 60;
  await page.route('**/v1/plan', route => route.fulfill({
    json: {
      ...verifiedAccount, has_password: true, google_linked: true,
      plan: 'pro', source: 'supporter', expires_at: Math.floor(Date.now() / 1000) + oneDay,
      overlay_history_limits: { free: 128, pro: 512 },
    },
  }));
  await openTab(page, 'Settings');
  await page.getByRole('tab', { name: 'Account & Cloud' }).click();
  const panel = page.locator('.hosted-plan');
  const profile = panel.locator('.hosted-profile');
  await expect(profile.locator('.account-summary')).toContainText(verifiedAccount.email);
  await expect(profile.locator('.account-summary')).toContainText('Email verified');
  await expect(profile.locator('.hosted-profile__methods li')).toHaveText(['Password', 'Google']);
  await expect(profile.locator('.hosted-profile__plan strong')).toHaveText('Pro');
  await expect(profile.locator('.hosted-profile__plan')).toContainText('supporter');
  await expect(panel.locator('dt').filter({ hasText: 'Pro' })).toContainText('Current');
  await expect(panel.locator('dd')).toHaveText(['128 events', '512 events', 'Coming soon']);
  await page.setViewportSize({ width: 360, height: 720 });
  expect(await panel.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  expect(await profile.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await expect(panel.locator('.hosted-plan__compare')).toBeVisible();
  await page.getByRole('radio', { name: 'My documents' }).click();
  await expect(panel).toBeHidden();
  await page.getByRole('button', { name: 'Import JSON' }).click();
  await expect(page.getByRole('dialog', { name: 'Import JSON' })).toBeVisible();
});

test('profile export excludes credentials and account deletion needs explicit confirmation and a fresh password', async ({ page }) => {
  await openController(page);
  await page.route('**/v1/plan', route => route.fulfill({
    json: {
      ...verifiedAccount, has_password: true, google_linked: false, plan: 'free', source: 'free',
      expires_at: null, overlay_history_limits: { free: 128, pro: 512 },
    },
  }));
  const submissions: unknown[] = [];
  await page.route('**/v1/account/delete', route => {
    submissions.push(route.request().postDataJSON());
    return route.fulfill({ status: submissions.length === 1 ? 403 : 204 });
  });
  await openTab(page, 'Settings');
  await page.getByRole('tab', { name: 'Account & Cloud' }).click();
  await page.setViewportSize({ width: 360, height: 720 });
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download profile' }).click();
  const file = await readFile(await (await download).path(), 'utf8');
  expect(JSON.parse(file)).toEqual({
    owner: verifiedAccount.owner, email: verifiedAccount.email, verified: true,
    hasPassword: true, googleLinked: false, plan: 'free', source: 'free',
    expiresAt: null, limits: { free: 128, pro: 512 },
  });

  const start = page.getByRole('button', { name: 'Delete account' });
  await start.click();
  const dialog = page.getByRole('dialog', { name: 'Delete account' });
  const submit = dialog.getByRole('button', { name: 'Delete account' });
  await expect(submit).toBeDisabled();
  await dialog.getByRole('checkbox').click();
  await expect(submit).toBeDisabled();
  await dialog.getByLabel('Password', { exact: true }).fill('cancelled');
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).toHaveCount(0);
  expect(submissions).toEqual([]);

  await start.click();
  await dialog.getByRole('checkbox').click();
  const field = dialog.getByLabel('Password', { exact: true });
  await expect(field).toHaveValue('');
  await field.fill('incorrect');
  await submit.click();
  await expect(dialog.getByRole('alert')).toContainText('verify your identity');
  await expect(field).toHaveValue('');
  await field.fill('confirmed');
  await submit.click();
  await expect(page.getByLabel('Email', { exact: true })).toBeVisible();
  expect(submissions).toEqual([
    { password: 'incorrect', confirm: 'DELETE' },
    { password: 'confirmed', confirm: 'DELETE' },
  ]);
  expect(await page.evaluate(() => sessionStorage.getItem('tiktools-web-session'))).toBeNull();
});
