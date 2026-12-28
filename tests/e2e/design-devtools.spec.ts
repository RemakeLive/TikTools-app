import { expect, test } from '@playwright/test';
import { testMessage } from '../../src/web/shared/i18n/test-message.ts';
import { ROUTE, RPC, defined } from '../shared/index.ts';
import { assertNoUnhandledCalls, emitPush, installFakeHost, openApp } from './fixtures/tiktools-host.ts';
import { emptyState } from './fixtures/states.ts';

const t = (key: string) => testMessage('en', key);

test.skip(process.env.TIKTOOLS_E2E_BUILT_APP === '1', 'The inspector is available in the development app.');

test('edits dimensions, colors and layout with the appropriate controls', async ({ page }) => {
  const capture = await installFakeHost(page, emptyState(), { locale: 'en' });
  await openApp(page, ROUTE.connections);
  await page.getByRole('button', { name: t('designDevtools.title'), exact: true }).click();
  const inspector = page.getByRole('region', { name: t('designDevtools.inspector') });
  await expect(inspector).toHaveCSS('position', 'fixed');
  await expect(inspector).toHaveCSS('z-index', '10011');
  await inspector.getByRole('button', { name: t('designDevtools.pick') }).click();
  await page.locator('.connections-page__servers h2').click();

  const target = page.locator('[data-design-preview]');

  await test.step('resize a flexible panel and undo the complete operation', async () => {
    const servers = page.locator('.connections-page__servers');
    const height = defined(await servers.boundingBox()).height;
    await page.locator('[data-design-resize="height"]').press('Shift+ArrowUp');
    await expect(servers).toHaveCSS('height', Math.round(height) - 10 + 'px');
    await inspector.getByRole('button', { name: t('designDevtools.undo') }).click();
    await expect(target).toHaveCount(0);
    expect(defined(await servers.boundingBox()).height).toBe(height);
  });

  await test.step('change dimensions with a number and a separate unit', async () => {
    await inspector.getByRole('tab', { name: t('designDevtools.groups.size') }).click();
    const number = inspector.getByRole('spinbutton', { name: t('designDevtools.properties.width') });
    await number.fill('24');
    await number.press('Tab');
    const widthUnit = t('designDevtools.properties.width') + ' · ' + t('designDevtools.unit');
    await inspector.getByRole('combobox', { name: widthUnit, exact: true }).selectOption('rem');
    await expect(inspector.getByText('width: 24rem;', { exact: true })).toHaveCount(0);
    await inspector.getByRole('tab', { name: t('designDevtools.changes') }).click();
    await expect(inspector.getByText('width: 24rem;', { exact: true })).toBeVisible();
    const classes = inspector.getByRole('button', { name: t('designDevtools.copyClasses') });
    await expect(classes).toHaveAttribute('title', '[width:24rem]');
  });

  await test.step('use the color picker field and the display choices', async () => {
    await inspector.getByRole('tab', { name: t('designDevtools.groups.appearance') }).click();
    const color = inspector.getByRole('textbox', { name: t('designDevtools.properties.background-color') });
    await color.fill('#123abc');
    await color.press('Tab');
    await expect(target).toHaveCSS('background-color', 'rgb(18, 58, 188)');
    const mode = t('designDevtools.properties.background-color') + ' · ' + t('designDevtools.cssMode');
    const toggle = inspector.getByRole('button', { name: mode, exact: true });
    await toggle.click();
    await color.fill('red');
    await color.press('Tab');
    await toggle.click();
    await expect(color).toHaveValue('#ff0000');
    await toggle.click();
    await expect(color).toHaveValue('red');
    await inspector.getByRole('tab', { name: t('designDevtools.groups.layout') }).click();
    await inspector.getByRole('combobox', { name: t('designDevtools.properties.display'), exact: true }).selectOption('none');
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

test('finds a panel by its visible title and keeps visual edits across component selections', async ({ page }) => {
  const capture = await installFakeHost(page, emptyState(), { locale: 'en' });
  await openApp(page, ROUTE.connections);
  await page.getByRole('button', { name: t('designDevtools.title'), exact: true }).click();
  const inspector = page.locator('.design-pane');
  const search = inspector.getByRole('searchbox');
  const live = page.locator('.connections-page__live');
  const title = live.locator('h2');
  const original = t('connections.live.title');
  await test.step('filter repeated panel instances and preview the matching instance', async () => {
    await search.fill('BasePanel.vue');
    const panels = inspector.getByRole('button', { name: /BasePanel/ });
    await expect(panels).toHaveCount(3);
    await expect(panels).toContainText([original, t('connections.explore.title'), t('connections.servers.title')]);
    const row = panels.filter({ hasText: original });
    await row.hover();
    await expect(page.locator('.design-outline')).toContainText('BasePanel ·');
    await row.click();
    await inspector.getByRole('textbox', { name: t('designDevtools.fields.title'), exact: true }).fill('Preview title');
    await inspector.getByRole('combobox', { name: t('designDevtools.fields.headerLayout') }).selectOption('stacked');
    await expect(title).toHaveText('Preview title');
    await expect(live).toHaveClass(/base-panel--stacked/);
  });

  await test.step('preview a button without activating it, then undo across selections', async () => {
    await inspector.getByRole('button', { name: t('designDevtools.finder') }).click();
    await search.fill('BaseButton ' + t('connections.explore.open'));
    await search.press('Enter');
    const button = page.locator('.connections-page__explorer .base-button').first();
    await inspector.getByRole('combobox', { name: t('designDevtools.fields.variant') }).selectOption('danger');
    await expect(button).toHaveClass(/base-button--danger/);
    await expect(title).toHaveText('Preview title');
    const undo = inspector.getByRole('button', { name: t('designDevtools.undo') });
    await undo.click();
    await expect(button).not.toHaveClass(/base-button--danger/);
    await undo.click();
    await expect(live).not.toHaveClass(/base-panel--stacked/);
    await inspector.getByRole('button', { name: t('designDevtools.redo') }).click();
    await expect(live).toHaveClass(/base-panel--stacked/);
  });

  await page.keyboard.press('Escape');
  await expect(inspector).toBeHidden();
  await expect(title).toHaveText(original);
  await expect(live).not.toHaveClass(/base-panel--stacked/);
  await assertNoUnhandledCalls(page);
  capture.assertClean();
});

test('picking a switch leaves it untouched and cancelling another pick keeps the inspector open', async ({ page }) => {
  const capture = await installFakeHost(page, emptyState(), { locale: 'en' });
  await openApp(page, ROUTE.connections);
  await page.getByRole('button', { name: t('designDevtools.title'), exact: true }).click();
  const inspector = page.locator('.design-pane');
  const pick = inspector.getByRole('button', { name: t('designDevtools.pick') });
  await pick.click();
  const toggle = page.getByRole('switch', { name: t('connections.monitor.start') });
  await toggle.hover();
  await expect(page.locator('.design-outline')).toContainText(/BaseSwitch · \d+ × \d+/);
  await toggle.click();
  await expect(toggle).not.toBeChecked();
  await expect(inspector.locator('.design-path')).toContainText('BaseSwitch.vue');
  await pick.click();
  await page.keyboard.press('Escape');
  await expect(inspector.locator('.design-path')).toContainText('BaseSwitch.vue');
  await assertNoUnhandledCalls(page);
  capture.assertClean();
});

test('on narrow screens the inspector leaves the selected button visible', async ({ page }) => {
  const capture = await installFakeHost(page, emptyState(), { locale: 'en' });
  await page.setViewportSize({ width: 390, height: 740 });
  await openApp(page, ROUTE.connections);
  await page.getByRole('button', { name: t('designDevtools.title'), exact: true }).click();
  const inspector = page.locator('.design-pane');
  const search = inspector.getByRole('searchbox');
  await search.fill('BaseButton ' + t('connections.explore.open'));
  await search.press('Enter');
  const button = page.locator('.connections-page__explorer .base-button').first();
  await expect(button).toBeInViewport();
  await expect(inspector.locator('.design-path')).toContainText('BaseButton.vue');
  await test.step('preview and undo the real button appearance without a theme wrapper', async () => {
    const original = await button.evaluate((element) => {
      const style = getComputedStyle(element);
      return {
        classes: element.className,
        backgroundColor: style.backgroundColor,
        borderRadius: style.borderRadius,
        height: style.height,
        hasThemeWrapper: element.closest('.rm-theme') !== null,
      };
    });
    expect(original.hasThemeWrapper).toBe(false);
    await inspector.getByRole('combobox', { name: t('designDevtools.fields.variant'), exact: true }).selectOption('danger');
    await expect(button).toHaveClass(/base-button--danger/);
    await inspector.getByRole('button', { name: t('designDevtools.undo') }).click();
    await expect(button).toHaveClass(original.classes);
    await expect(button).toHaveCSS('background-color', original.backgroundColor);
    await expect(button).toHaveCSS('border-radius', original.borderRadius);
    await expect(button).toHaveCSS('height', original.height);
  });
  const panel = defined(await inspector.boundingBox());
  const control = defined(await button.boundingBox());
  expect(control.y >= panel.y + panel.height || control.y + control.height <= panel.y).toBeTruthy();
  await assertNoUnhandledCalls(page);
  capture.assertClean();
});

test('editing field appearance never exposes or changes its bound value', async ({ page }) => {
  const capture = await installFakeHost(page, emptyState(), { locale: 'en' });
  await openApp(page, ROUTE.connections);
  const handle = page.locator('#live-handle');
  await handle.fill('example_channel');
  await page.getByRole('button', { name: t('designDevtools.title'), exact: true }).click();
  const inspector = page.locator('.design-pane');
  const search = inspector.getByRole('searchbox');
  await search.fill('example_channel');
  await expect(inspector.getByText(t('designDevtools.empty'))).toBeVisible();
  await search.fill('BaseTextField');
  await search.press('ArrowDown');
  await page.keyboard.press('Enter');
  const props = inspector.getByRole('tabpanel', { name: t('designDevtools.props') });
  await expect(props.getByRole('textbox')).toHaveCount(1);
  await props.getByRole('textbox').fill('Sample placeholder');
  await handle.press('Escape');
  await expect(inspector).toBeVisible();
  await expect(handle).toHaveAttribute('placeholder', 'Sample placeholder');
  await expect(handle).toHaveValue('example_channel');
  await inspector.getByRole('button', { name: t('designDevtools.reset') }).click();
  await expect(handle).toHaveAttribute('placeholder', t('connections.live.handlePlaceholder'));
  await expect(handle).toHaveValue('example_channel');
  await assertNoUnhandledCalls(page);
  capture.assertClean();
});

test('keeps the editor in place and shows code only in the Changes tab', async ({ page }) => {
  const capture = await installFakeHost(page, emptyState(), { locale: 'en' });
  await openApp(page, ROUTE.connections);
  await page.getByRole('button', { name: t('designDevtools.title'), exact: true }).click();
  const inspector = page.locator('.design-pane');
  await inspector.getByRole('searchbox').fill('BasePanel ' + t('connections.live.title'));
  await inspector.getByRole('searchbox').press('Enter');
  const changes = inspector.getByRole('tab', { name: t('designDevtools.changes') });
  const title = inspector.getByRole('textbox', { name: t('designDevtools.fields.title'), exact: true });
  const tabPosition = defined(await changes.boundingBox());
  const fieldPosition = defined(await title.boundingBox());
  const bounds = defined(await inspector.boundingBox());
  await title.fill('Sample');
  await expect(inspector.getByText('title="Sample"')).toHaveCount(0);
  expect(await title.boundingBox()).toEqual(fieldPosition);
  expect(await changes.boundingBox()).toEqual(tabPosition);

  await changes.click();
  await expect(inspector.getByText('title="Sample"')).toBeVisible();
  await inspector.getByRole('button', { name: t('designDevtools.undo') }).click();
  await expect(inspector.getByText(t('designDevtools.noChanges'))).toBeVisible();
  await changes.press('Home');
  await expect(inspector.getByRole('tab', { name: t('designDevtools.props') })).toHaveAttribute('aria-selected', 'true');
  expect(await inspector.boundingBox()).toEqual(bounds);
  expect(await title.boundingBox()).toEqual(fieldPosition);
  await assertNoUnhandledCalls(page);
  capture.assertClean();
});

test('resizes a real panel with one undo step per drag and cancels the next drag with Escape', async ({ page }) => {
  const capture = await installFakeHost(page, emptyState(), { locale: 'en' });
  await openApp(page, ROUTE.connections);
  await page.getByRole('button', { name: t('designDevtools.title'), exact: true }).click();
  const inspector = page.locator('.design-pane');
  await inspector.getByRole('searchbox').fill('BasePanel ' + t('connections.live.title'));
  await inspector.getByRole('searchbox').press('Enter');
  await inspector.getByRole('tab', { name: t('designDevtools.groups.size') }).click();
  const panel = page.locator('.connections-page__live');
  const original = defined(await panel.boundingBox());
  const width = Math.round(original.width) - 64;
  const height = Math.round(original.height) - 40;
  const handle = (key: string) => page.getByRole('button', { name: t('designDevtools.handles.' + key), exact: true });

  await test.step('drag the corner, updating both dimensions and the size editor', async () => {
    await handle('both').hover();
    await page.mouse.down();
    await page.mouse.move(original.x + width, original.y + height, { steps: 8 });
    await expect(panel).toHaveCSS('width', width + 'px');
    await expect(panel).toHaveCSS('height', height + 'px');
    await handle('both').press('ArrowRight');
    await expect(panel).toHaveCSS('width', width + 'px');
    await page.mouse.up();
    await expect(inspector.getByRole('spinbutton', { name: t('designDevtools.properties.width') })).toHaveValue(width.toFixed(2));
    await inspector.getByRole('button', { name: t('designDevtools.undo') }).click();
    await expect(panel).not.toHaveAttribute('data-design-preview');
    await inspector.getByRole('button', { name: t('designDevtools.redo') }).click();
    await expect(panel).toHaveCSS('width', width + 'px');
    await expect(panel).toHaveCSS('height', height + 'px');
  });

  await test.step('cancel an edge drag while preserving the last committed dimensions', async () => {
    await handle('width').hover();
    await page.mouse.down();
    await page.mouse.move(original.x + width + 20, original.y + height / 2);
    await expect(panel).toHaveCSS('width', width + 20 + 'px');
    await page.keyboard.press('Escape');
    await page.mouse.up();
    await expect(panel).toHaveCSS('width', width + 'px');
    await expect(inspector).toBeVisible();
    await handle('height').press('ArrowUp');
    await expect(panel).toHaveCSS('height', height - 1 + 'px');
    await expect(panel).toHaveCSS('width', width + 'px');
    await handle('width').hover();
    await page.mouse.down();
    await page.mouse.move(original.x + width + 20, original.y + height / 2);
    await inspector.getByRole('button', { name: t('designDevtools.reset') }).press('Enter');
    await page.mouse.up();
    await expect(panel).not.toHaveAttribute('data-design-preview');
    await expect(inspector.getByRole('button', { name: t('designDevtools.undo') })).toBeDisabled();
  });
  await assertNoUnhandledCalls(page);
  capture.assertClean();
});

test('uses size transitions for inspector controls and follows the reduced motion preference', async ({ page }) => {
  const capture = await installFakeHost(page, emptyState(), { locale: 'en' });
  await openApp(page, ROUTE.connections);
  await page.getByRole('button', { name: t('designDevtools.title'), exact: true }).click();
  const inspector = page.locator('.design-pane');
  await expect(inspector).toHaveCSS('transition-duration', '0s');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect(inspector).not.toHaveCSS('transition-duration', '0s');
  await expect(inspector).toHaveCSS('transition-property', /height, width/);
  const bounds = defined(await inspector.boundingBox());
  await inspector.getByRole('button', { name: t('designDevtools.expand') }).click();
  await expect.poll(async () => defined(await inspector.boundingBox()).width).toBeGreaterThan(bounds.width);
  await inspector.getByRole('button', { name: t('designDevtools.pick') }).click();
  await expect.poll(async () => defined(await inspector.boundingBox()).height).toBeLessThan(bounds.height);
  await assertNoUnhandledCalls(page);
  capture.assertClean();
});

test('the inspector follows the active modal and restores its position after Escape', async ({ page }) => {
  const state = emptyState();
  state.announcedMethods = [RPC.liveProviderList, RPC.liveProviderConnect];
  state.livePlatforms = [{
    id: 'org.example.demo',
    enabled: true,
    source: 'installed',
    manifest: { name: 'Demo LIVE', capabilities: ['live.ingest'] },
  }];
  const capture = await installFakeHost(page, state, { locale: 'en' });
  await openApp(page, ROUTE.connections);
  await page.getByRole('button', { name: t('designDevtools.title'), exact: true }).click();
  const inspector = page.locator('.design-pane');
  const manage = page.locator('.connections-platforms__manage');
  await manage.click();
  const dialog = page.getByRole('dialog', { name: t('providers.add') });
  const remove = dialog.locator('.provider-manager__installed').getByRole('button', { name: /Demo LIVE/ });

  await test.step('pick the remove button without activating it, preview and undo', async () => {
    await expect(dialog.locator('.design-pane')).toBeVisible();
    await inspector.getByRole('button', { name: t('designDevtools.pick') }).click();
    await remove.click();
    await expect(page.locator('dialog:modal')).toHaveCount(1);
    await expect(dialog.locator('[data-design-resize="width"]')).toBeVisible();
    await inspector.getByRole('tab', { name: t('designDevtools.groups.size') }).click();
    const width = inspector.getByRole('spinbutton', { name: t('designDevtools.properties.width') });
    await width.fill('48');
    await width.press('Tab');
    await expect(dialog.locator('[data-design-preview]')).toHaveCount(1);
    await inspector.getByRole('button', { name: t('designDevtools.undo') }).click();
    await expect(dialog.locator('[data-design-preview]')).toHaveCount(0);
  });

  await test.step('close only the top confirmation, then return to Connections', async () => {
    await remove.click();
    const confirmation = page.getByRole('dialog', { name: /Demo LIVE/ });
    await expect(confirmation.locator('.design-pane')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog.locator('.design-pane')).toBeVisible();
    await expect(remove).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(manage).toBeFocused();
    await expect(page.locator('body > .design-pane')).toBeVisible();
  });

  await test.step('reopen the editor after closing it inside a modal', async () => {
    await manage.click();
    await inspector.getByRole('button', { name: t('common.close'), exact: true }).click();
    await expect(inspector).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(manage).toBeFocused();
    await page.getByRole('button', { name: t('designDevtools.title'), exact: true }).click();
    await expect(page.locator('body > .design-pane')).toBeVisible();
  });
  await assertNoUnhandledCalls(page);
  capture.assertClean();
});

for (const theme of ['light', 'dark'] as const) {
  test(`closing the inspector restores an existing button in the ${theme} theme`, async ({ page }) => {
    const capture = await installFakeHost(page, emptyState(), { locale: 'en' });
    await page.addInitScript(value => localStorage.setItem('tiktok-live-theme', value), theme);
    await openApp(page, ROUTE.connections);
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
    const button = page.locator('.connections-page__explorer .base-button').first();
    await expect(button).toBeVisible();
    const original = await button.evaluate(element => element.className);

    await page.getByRole('button', { name: t('designDevtools.title'), exact: true }).click();
    const inspector = page.locator('.design-pane');
    const search = inspector.getByRole('searchbox');
    await search.fill('BaseButton ' + t('connections.explore.open'));
    await search.press('Enter');
    await expect(inspector.locator('.design-path')).toContainText('BaseButton.vue');
    const variant = inspector.getByRole('combobox', { name: t('designDevtools.fields.variant'), exact: true });
    await variant.selectOption('danger');
    await expect(button).toHaveClass(/base-button--danger/);

    await inspector.getByRole('button', { name: t('common.close'), exact: true }).click();
    await expect(inspector).toBeHidden();
    await expect(button).toHaveClass(original);
    await assertNoUnhandledCalls(page);
    capture.assertClean();
  });
}
