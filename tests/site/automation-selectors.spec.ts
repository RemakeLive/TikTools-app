import { expect, test } from '@playwright/test';
import { demoUrl, instanceId } from './support/index.ts';
import { testMessage } from '../../src/web/shared/i18n/test-message.ts';

for (const locale of ['es', 'en'] as const) {
  test(`automation profiles, gift parameters and condition popups remain usable in ${locale}`, async ({ page }) => {
    await page.goto(demoUrl({ scenario: 'automation', locale, instance: instanceId('selectors', locale) }));
    const trigger = page.locator('.profile-toolbar__trigger');
    await test.step('keep the profile counters on the same row as the name and menu', async () => {
      for (const width of [1236, 390]) {
        await page.setViewportSize({ width, height: 710 });
        await trigger.click();
        const row = page.locator('.profile-panel__option--active');
        await expect(row).toBeVisible();
        const centers = await row.locator('.profile-panel__option-name, .profile-panel__stat, .profile-panel__kebab')
          .evaluateAll(items => items.map(item => item.getBoundingClientRect().y + item.getBoundingClientRect().height / 2));
        expect(centers).toHaveLength(4);
        expect(Math.max(...centers) - Math.min(...centers)).toBeLessThan(2);
        await row.locator('.rm-catalog-row__open').press('Enter');
        await expect(trigger).toBeFocused();
      }
    });
    await test.step('choose a catalog gift and save its name in the rule', async () => {
      await page.setViewportSize({ width: 1236, height: 710 });
      await page.locator('[data-guide="automation-templates"]').click();
      await page.getByRole('button', { name: testMessage(locale, 'automations.builtinTemplates.giftSoundTitle') }).click();
      const picker = page.locator('.rule-templates__params').getByRole('combobox');
      await expect(picker).toHaveValue('Rose');
      await picker.click();
      await expect(page.getByRole('option', { name: /Rose/ })).toContainText(testMessage(locale, 'schemaForm.diamond', { count: 1 }));
      await picker.fill('gal');
      await page.getByRole('option', { name: /Galaxy/ }).click();
      await expect(picker).toHaveValue('Galaxy');
      await page.locator('.rule-templates__params input:not([role=combobox])').fill('alert.mp3');
      await page.getByRole('button', { name: testMessage(locale, 'automations.templates.create'), exact: true }).click();
      await page.getByText('Gift sound', { exact: true }).first().click();
      await expect(page.locator('.condition-builder__value [role=combobox]').first()).toHaveValue('Galaxy');
    });
    await test.step('the field popup has its own opaque scrollable surface', async () => {
      const field = page.locator('.condition-builder__field [role=combobox]').first();
      await expect(field).toHaveAttribute('title', 'event.data.giftName');
      await field.fill('diamondCount');
      await expect(page.locator('.base-search-select__listbox').getByRole('option')).toHaveCount(1);
      await field.press('Escape');
      await expect(field).toHaveAttribute('title', 'event.data.giftName');
      if (locale === 'es') await expect(field).toHaveValue(testMessage(locale, 'automation.event.field.event.data.giftName.label'));
      await page.locator('.condition-builder__operator [role=combobox]').first().click();
      const list = page.locator('.base-combo-box__listbox');
      await expect(list).toBeVisible();
      await expect(list).toHaveCSS('overflow-y', 'auto');
      await expect(list).toHaveCSS('background-color', /^rgb\(/);
      await expect(list).toHaveCSS('list-style-type', 'none');
    });
  });
}

test('the narrow inspector keeps its close action next to its title', async ({ page }) => {
  await page.setViewportSize({ width: 503, height: 637 });
  await page.goto(demoUrl({ scenario: 'feed', locale: 'es', instance: instanceId('inspector', 'es') }));
  const header = page.locator('.feed-inspector .base-panel__header');
  await expect(header).toBeVisible();
  const centers = await header.locator('h2, button').evaluateAll(items =>
    items.map(item => item.getBoundingClientRect().y + item.getBoundingClientRect().height / 2));
  expect(centers).toHaveLength(2);
  expect(Math.max(...centers) - Math.min(...centers)).toBeLessThan(2);
});
