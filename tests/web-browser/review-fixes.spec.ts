import { expect, test } from '@playwright/test';
import { entry, installStage, openController, openStageSource, openTab, signIn } from './workspace.ts';

test('light theme changes the document appearance', async ({ page }) => {
  await openController(page);
  await openTab(page, 'Settings');
  await page.getByRole('radio', { name: 'Light' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.getByRole('radio', { name: 'Dark' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

test('web settings fit a phone and preview all three themes with keyboard controls', async ({ page }) => {
  await openController(page);
  await openTab(page, 'Settings');
  await page.setViewportSize({ width: 360, height: 640 });
  const themes = page.getByRole('radiogroup', { name: 'Theme' });
  await expect(themes.locator('.appearance-sample')).toHaveCount(3);
  await expect(themes.getByRole('radio', { name: 'System' }).locator('.appearance-sample > span')).toHaveCount(2);
  const light = themes.getByRole('radio', { name: 'Light' });
  const dark = themes.getByRole('radio', { name: 'Dark' });
  await light.click();
  await light.press('ArrowRight');
  await expect(dark).toBeChecked();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  expect(await themes.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
  const pane = page.locator('.settings-page__content');
  expect(await pane.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
  await expect(page.getByRole('switch', { name: 'Reduced motion' })).toBeVisible();
  await expect(page.locator('[data-guide="settings-updater"]')).toHaveCount(0);
});

test('a new web account can sign out locally even when revocation is offline', async ({ page }) => {
  await page.goto(entry);
  await page.getByRole('button', { name: 'Create account' }).click();
  await page.getByLabel('Email').fill('standalone@example.test');
  await page.locator('#login-password').fill('demo-8!🌹');
  await page.locator('button[type=submit]').click();
  await expect(page.getByRole('textbox', { name: 'Creator', exact: true })).toBeVisible();
  await page.route('**/v1/session', route => route.fulfill({ status: 503 }));
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeEnabled();
  await expect(page.getByRole('status', { name: 'RemakeLive Studio web' })).toContainText('Server sign-out could not be confirmed');
  await page.reload();
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeEnabled();
  await expect(page.getByRole('status', { name: 'RemakeLive Studio web' })).toBeEmpty();
});

test('clipboard failure keeps the overlay URL available for manual copy', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText() { return Promise.reject(new Error('denied')); } },
    });
  });
  await openController(page);
  await installStage(page);
  await openStageSource(page);
  const source = page.locator('[data-overlay-url] input');
  await page.locator('[data-overlay-url] button').click();
  await expect(source).toHaveAttribute('type', 'text');
  await page.getByRole('button', { name: 'OBS browser source' }).click();
  await expect(source).toBeHidden();
  await openStageSource(page);
  await expect(source).toHaveAttribute('type', 'password');
  await page.locator('[data-overlay-copy]').getByRole('button').click();
  await expect(page.getByRole('status', { name: 'RemakeLive Studio web' })).toHaveText(
    'The overlay URL could not be copied. Select the URL and copy it manually.',
  );
  await expect(page.getByRole('button', { name: 'Copied' })).toHaveCount(0);
  await expect(source).toBeFocused();
  await expect(source).toHaveAttribute('type', 'text');
  await source.blur();
  await expect(source).toHaveAttribute('type', 'password');
});

test('reduced motion applies to the workspace and both Stage previews', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await openController(page);
  await openTab(page, 'Settings');
  const toggle = page.getByText('Reduced motion', { exact: true });
  await toggle.click();
  await expect(page.locator('html')).toHaveAttribute('data-reduced-motion', '');
  await installStage(page);
  const plugin = page.frameLocator('[data-plugin-frame]');
  const overlay = page.frameLocator('[data-overlay-preview]');
  await expect(plugin.locator('html')).toHaveAttribute('data-reduced-motion', '');
  await expect(overlay.locator('html')).toHaveAttribute('data-reduced-motion', '');
  await page.locator('[data-overlay-test]').getByRole('button').click();
  await expect(plugin.locator('#plugin-alert strong')).toHaveText('Luna sent Rose!');
  await expect(plugin.locator('#plugin-alert [data-stage]')).toHaveCSS('transform', 'none');
  await openTab(page, 'Settings');
  await toggle.click();
  await openTab(page, 'Stage Alerts');
  await expect(overlay.locator('html')).not.toHaveAttribute('data-reduced-motion', '');
  await openTab(page, 'Settings');
  await toggle.click();
  await page.getByRole('button', { name: 'Save preferences' }).click();
  await expect(page.getByRole('status', { name: 'RemakeLive Studio web' })).toHaveText('Preferences saved to RemakeBackend.');
  await page.reload();
  await expect(page.locator('[data-stage-alerts]')).toBeVisible();
  await openTab(page, 'Settings');
  await expect(page.getByRole('button', { name: 'Save preferences' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-reduced-motion', '');
});

test('a delayed document list stays hidden until the current session finishes loading', async ({ page }) => {
  await openController(page);
  const pending = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  await page.route('**/v1/documents', async route => {
    if (route.request().method() !== 'GET') {
      await route.continue();
      return;
    }
    pending.resolve();
    await release.promise;
    await route.continue();
  });
  await page.reload();
  await pending.promise;
  await expect(page.getByRole('textbox', { name: 'Creator', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Save preferences' })).toHaveCount(0);
  await expect(page.locator('.web-login')).toHaveCount(0);
  await expect(page.getByRole('status')).toHaveAttribute('aria-busy', 'true');
  release.resolve();
  await expect(page.getByRole('textbox', { name: 'Creator', exact: true })).toBeVisible();
});

test('sign-out clears preferences and ignores a delayed save response', async ({ page }) => {
  await signIn(page);
  await openTab(page, 'Settings');
  const pending = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  await page.route('**/v1/documents/preferences', async route => {
    pending.resolve();
    await release.promise;
    await route.fulfill({ json: { id: 'preferences', revision: 999, document: { schema: 'preferences/v1' } } });
  });
  await page.getByRole('button', { name: 'Save preferences' }).click();
  await pending.promise;
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeEnabled();
  const response = page.waitForResponse('**/v1/documents/preferences');
  release.resolve();
  await response;
  await expect(page.getByRole('status', { name: 'RemakeLive Studio web' })).toBeEmpty();
  await expect(page.getByText('preferences · r999')).toHaveCount(0);
});

test('storage restrictions and pending Stage requests do not block logout', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'sessionStorage', {
      get() { throw new DOMException('Storage unavailable', 'SecurityError'); },
    });
  });
  await page.goto(entry);
  await page.getByRole('button', { name: 'Create account' }).click();
  await page.getByLabel('Email').fill('memory-only@example.test');
  await page.locator('#login-password').fill('memory-only-test');
  await page.locator('button[type=submit]').click();
  await expect(page.locator('[data-live-empty]')).toBeVisible();

  const pending = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  await page.route('**/v1/overlays/*/tokens', async route => {
    pending.resolve();
    await release.promise;
    await route.fulfill({ json: { overlay_id: 'main', token: 'previous', id: 'source' } });
  });
  await openTab(page, 'Plugins');
  await page.locator('[data-plugin-id="tiktools.stage-alerts"]').getByRole('button', { name: 'Install' }).click();
  await pending.promise;
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeEnabled();
  const response = page.waitForResponse('**/v1/overlays/*/tokens');
  release.resolve();
  await response;
  await expect(page.locator('[data-stage-alerts]')).toHaveCount(0);
  await expect(page.getByRole('status', { name: 'RemakeLive Studio web' })).toBeEmpty();
});
