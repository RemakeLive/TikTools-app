import { expect, test } from '@playwright/test';
import { testMessage } from '../../src/web/shared/i18n/test-message.ts';
import { ROUTE } from '../shared/index.ts';
import { emptyState } from './fixtures/states.ts';
import { emitPush, installFakeHost, legacyMessagesOf, openApp, waitForFrontend } from './fixtures/tiktools-host.ts';

test('the native View menu opens command search', async ({ page }) => {
  const capture = await installFakeHost(page, emptyState());
  await openApp(page);
  await emitPush(page, { type: 'shell-menu-action', id: 'commands' });
  await expect(page.getByRole('combobox', { name: testMessage('en', 'settingsLayout.workspace.palette') })).toBeFocused();
  capture.assertClean();
});

test('appearance switches the app and native menu and remembers the theme after reload', async ({ page }) => {
  const capture = await installFakeHost(page, emptyState());
  await openApp(page, ROUTE.settings);

  const root = page.locator('html');
  const themePicker = (locale: 'en' | 'es') => page.getByRole('combobox', { name: testMessage(locale, 'settingsLayout.appearance.label') });
  const lastMenu = async () => (await legacyMessagesOf(page, 'shell-menu')).at(-1);
  await expect(themePicker('en')).toHaveText(testMessage('en', 'settingsLayout.appearance.dark'));
  await expect.poll(lastMenu).toMatchObject({ theme: 'dark' });

  await themePicker('en').click();
  await page.getByRole('option', { name: testMessage('en', 'settingsLayout.appearance.light'), exact: true }).click();
  await expect(root).toHaveAttribute('data-theme', 'light');
  await expect.poll(lastMenu).toMatchObject({ theme: 'light' });

  await page.reload();
  await waitForFrontend(page);
  await expect(root).toHaveAttribute('data-theme', 'light');
  await expect(themePicker('en')).toHaveText(testMessage('en', 'settingsLayout.appearance.light'));
  await expect.poll(lastMenu).toMatchObject({ theme: 'light' });

  await page.setViewportSize({ width: 390, height: 844 });
  await emitPush(page, { type: 'shell-menu-action', id: 'locale:es' });
  const spanishViewMenu = { id: 'view', label: testMessage('es', 'menu.view') };
  await expect.poll(lastMenu).toMatchObject({
    theme: 'light',
    menus: expect.arrayContaining([expect.objectContaining(spanishViewMenu)]),
  });

  await themePicker('es').click();
  await page.getByRole('option', { name: testMessage('es', 'settingsLayout.appearance.dark'), exact: true }).click();
  await expect(root).toHaveAttribute('data-theme', 'dark');
  await expect.poll(lastMenu).toMatchObject({
    theme: 'dark',
    menus: expect.arrayContaining([expect.objectContaining(spanishViewMenu)]),
  });
  capture.assertClean();
});

test('native header Help opens the guide catalog from the feed', async ({ page }) => {
  await installFakeHost(page, emptyState());
  await openApp(page, ROUTE.root);

  const catalogTitle = testMessage('en', 'guides.catalog.title');
  const lastMenu = async () => (await legacyMessagesOf(page, 'shell-menu')).at(-1);
  await expect.poll(lastMenu).toMatchObject({
    menus: expect.arrayContaining([expect.objectContaining({
      id: 'help',
      label: testMessage('en', 'menu.help'),
      items: [{ id: 'help:guides', label: catalogTitle }],
    })]),
  });
  await expect(page.getByRole('button', { name: catalogTitle, exact: true })).toHaveCount(0);
  await emitPush(page, { type: 'shell-menu-action', id: 'help:guides' });
  await expect(page.getByRole('dialog', { name: catalogTitle })).toBeVisible();
});
