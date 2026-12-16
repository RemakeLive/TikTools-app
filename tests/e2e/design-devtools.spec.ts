import { expect, test } from '@playwright/test';
import { testMessage } from '../../src/web/shared/i18n/test-message.ts';
import { ROUTE, defined } from '../shared/index.ts';
import { assertNoUnhandledCalls, emitPush, installFakeHost, openApp } from './fixtures/tiktools-host.ts';
import { emptyState } from './fixtures/states.ts';

const t = (key: string) => testMessage('en', key);

test.skip(process.env.TIKTOOLS_E2E_BUILT_APP === '1', 'The inspector is available in the development app.');

test('edits dimensions, colors and layout with the appropriate controls', async ({ page }) => {
  const capture = await installFakeHost(page, emptyState(), { locale: 'en' });
  await openApp(page, ROUTE.connections);
  await page.getByRole('button', { name: t('designDevtools.title'), exact: true }).click();
  const inspector = page.getByRole('region', { name: t('designDevtools.inspector') });
  await inspector.getByRole('button', { name: t('designDevtools.pick') }).click();
  await page.locator('.connections-page__servers h2').click();

  const property = inspector.getByRole('combobox', { name: t('designDevtools.property'), exact: true });
  const preview = inspector.getByRole('button', { name: t('designDevtools.apply'), exact: true });
  const target = page.locator('[data-design-preview]');

  await test.step('change dimensions with a number and a separate unit', async () => {
    await property.selectOption('width');
    const number = inspector.getByRole('spinbutton', { name: t('designDevtools.value') });
    await number.fill('24');
    await number.press('Tab');
    await inspector.getByRole('combobox', { name: t('designDevtools.unit') }).selectOption('rem');
    await preview.click();
    await expect(inspector.getByRole('textbox', { name: t('designDevtools.previewCss') })).toHaveValue('width: 24rem;');
  });

  await test.step('use the color picker field and the display choices', async () => {
    await property.selectOption('background-color');
    const color = inspector.getByRole('textbox', { name: t('designDevtools.colorValue') });
    await color.fill('#123abc');
    await color.press('Tab');
    await preview.click();
    await expect(target).toHaveCSS('background-color', 'rgb(18, 58, 188)');
    await property.selectOption('display');
    await inspector.getByRole('combobox', { name: t('designDevtools.value'), exact: true }).selectOption('none');
    await preview.click();
    await expect(target).toHaveCSS('display', 'none');
    await expect(inspector).toBeVisible();
  });

  await test.step('restore the real panel even after its preview hides it', async () => {
    await inspector.getByRole('button', { name: t('designDevtools.reset') }).click();
    await expect(target).toHaveCount(0);
    await expect(page.locator('.connections-page__servers')).toBeVisible();
  });
  await assertNoUnhandledCalls(page);
  capture.assertClean();
});

test('localizes the inspector and resizes it by keyboard and pointer', async ({ page }) => {
  const capture = await installFakeHost(page, emptyState(), { locale: 'en' });
  await openApp(page, ROUTE.connections);
  await page.getByRole('button', { name: t('designDevtools.title'), exact: true }).click();
  const inspector = page.locator('.design-pane');
  await emitPush(page, { type: 'shell-menu-action', id: 'locale:es' });
  await expect(inspector).toHaveAccessibleName(testMessage('es', 'designDevtools.inspector'));
  const grip = inspector.getByRole('separator', { name: testMessage('es', 'designDevtools.resize') });
  const width = defined(await inspector.boundingBox()).width;
  await grip.press('ArrowLeft');
  expect(defined(await inspector.boundingBox()).width).toBe(width + 16);

  const bounds = defined(await grip.boundingBox());
  await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
  await page.mouse.down();
  await page.mouse.move(bounds.x + bounds.width / 2 - 40, bounds.y + bounds.height / 2);
  await page.mouse.up();
  expect(defined(await inspector.boundingBox()).width).toBe(width + 56);
  await assertNoUnhandledCalls(page);
  capture.assertClean();
});
