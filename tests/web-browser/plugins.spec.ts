import { expect, test } from '@playwright/test';
import {
  entry, installStage, newStageProject, openController, openStageSource, openTab, selectStageProject,
} from './workspace.ts';

test('web plugins install in an opaque sandbox and desktop plugins stay locked', async ({ page }) => {
  await openController(page);
  await openTab(page, 'Plugins');

  const hotkeys = page.locator('[data-plugin-id="hotkeys"]');
  const search = page.locator('.plugin-catalog__search input');
  const download = page.getByRole('link', { name: 'Download the desktop app' });
  await search.fill('stage');
  await expect(hotkeys).toHaveCount(0);
  await expect(download).toHaveCount(0);
  await expect(page.getByRole('list', { name: 'Web plugins' })).toContainText('Stage Alerts');
  await expect(page.locator('[data-plugin-id="tiktools.stage-alerts"]')).toBeVisible();
  await search.clear();
  await expect(page.locator('[data-guide="plugins-install"]')).toHaveCount(0);
  await expect(hotkeys).toHaveAttribute('data-locked', 'true');
  await expect(hotkeys.getByRole('button')).toHaveAttribute('title', 'This plugin needs the desktop app.');
  await expect(page.getByRole('list', { name: 'Desktop only' })).toContainText('Hotkeys');
  await expect(download).toHaveCount(1);
  await expect(download).toHaveAttribute('href', 'https://github.com/RemakeLive/remakelive-studio/releases');
  await expect(hotkeys.getByRole('button', { name: 'Install' })).toBeDisabled();

  for (const id of ['minecraft', 'peak', 'repo.game', 'sonora', 'local-actions']) {
    await expect(page.locator(`[data-plugin-id="${id}"]`)).toHaveAttribute('data-locked', 'true');
  }

  const declarative = page.locator('[data-plugin-id="overlay.declarative"]');
  await expect(declarative).toHaveCount(0);
  await expect(page.locator('[data-stage-alerts]')).toHaveCount(0);

  await page.locator('[data-plugin-id="tiktools.stage-alerts"]').getByRole('button', { name: /^(Install|Open)$/ }).click();
  const frame = page.locator('iframe[data-plugin-frame]');
  await expect(frame).toHaveAttribute('sandbox', 'allow-scripts');
  const plugin = page.frameLocator('iframe[data-plugin-frame]');
  await expect(plugin.getByRole('heading', { name: 'Stage Alerts' })).toBeVisible();
  expect(await plugin.locator('body').evaluate(() => window.origin)).toBe('null');
  expect(await plugin.locator('body').evaluate(() => {
    try {
      return localStorage.getItem('tiktools-session');
    } catch {
      return 'blocked';
    }
  })).toBe('blocked');
});

test('Spanish mobile catalog separates desktop downloads from browser plugins', async ({ page }) => {
  await openController(page);
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto(entry.replace('locale=en', 'locale=es'));
  await openTab(page, 'Plugins');
  const catalog = page.locator('.plugin-catalog__body');
  const download = catalog.getByRole('link', { name: 'Descargar la app de escritorio' });
  await expect(download).toHaveAttribute('target', '_blank');
  await expect(download).toHaveAttribute('rel', 'noopener noreferrer');
  await expect(catalog.getByRole('list', { name: 'Solo en escritorio' })).toContainText('Atajos de teclado');
  await expect(catalog.getByRole('list', { name: 'Plugins web' })).toContainText('Muestra alertas del directo');
  await download.focus();
  await expect(download).toBeFocused();
  await expect(download).toBeInViewport({ ratio: 1 });
  expect(await download.evaluate(link => link.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);
  expect(await catalog.evaluate(list => list.scrollWidth <= list.clientWidth)).toBe(true);
  await catalog.getByRole('button', { name: 'Automatizaciones' }).click();
  await expect(page.locator('.automations-page')).toBeVisible();
});

test('the account remembers browser plugins without downloading weights or auto-enabling ONNX', async ({ page }) => {
  const models: string[] = [];
  page.on('request', request => {
    if (/inference-worker|huggingface|\.wasm$/.test(request.url())) models.push(new URL(request.url()).pathname);
  });
  await openController(page);
  await openTab(page, 'Plugins');
  const listing = page.locator('[data-plugin-id="moderation"]');
  const install = listing.getByRole('button', { name: 'Install', exact: true });
  const open = listing.getByRole('button', { name: 'Open', exact: true });
  await install.click();
  const panel = page.locator('[data-inference="moderation"]');
  await expect(panel).toContainText('Event filters');
  await page.keyboard.press('Escape');
  await expect(open).toBeEnabled();
  await page.reload();
  await openTab(page, 'Plugins');
  await open.click();
  await expect(panel).toContainText('Download');
  await panel.getByRole('button', { name: 'Uninstall' }).click();
  await expect(install).toBeEnabled();
  await page.reload();
  await openTab(page, 'Plugins');
  await expect(install).toBeEnabled();
  expect(models).toEqual([]);
});

test('declarative captions use their own saved project and inert overlay output on mobile', async ({ page, browser }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await openController(page);
  await installStage(page);
  const source = page.locator('[data-overlay-url] input');
  const stageUrl = await source.inputValue();
  await newStageProject(page, 'New caption');
  const editor = page.locator('[data-caption-overlay]');
  await expect(editor).toBeVisible();
  await openStageSource(page);
  await expect(editor.locator('[data-overlay-url] input')).toBeVisible();
  const url = await source.inputValue();
  expect(url !== stageUrl).toBe(true);
  const message = editor.getByLabel('Alert message');
  const send = editor.locator('[data-overlay-test] button');
  const draft = page.frameLocator('[data-plugin-frame]').locator('[data-caption="follow"]');
  const isolated = await browser.newContext();
  const player = await isolated.newPage();
  await player.goto(url);
  await expect(player.locator('body')).toHaveAttribute('data-ready', 'true');
  await test.step('edit a plain text message and persist the selected colors', async () => {
    await editor.getByRole('radio', { name: 'Follow' }).click();
    await message.fill('Hello <b>{name}</b>');
    await editor.getByRole('radio', { name: 'Pink' }).click();
    await editor.getByRole('radio', { name: '10 s' }).click();
    await expect(draft).toHaveAttribute('data-accent', 'pink');
    await expect(draft.locator('strong')).toHaveText('Hello <b>Luna</b>');
    await expect(draft.locator('b')).toHaveCount(0);
    await expect(send).toBeDisabled();
    await editor.getByRole('button', { name: 'Save overlay' }).click();
    await expect(editor.getByText('Overlay saved.')).toBeVisible();
  });
  await test.step('switch Stage layouts and restore the same secret URL without publishing', async () => {
    await selectStageProject(page, /^stage-alerts ·/);
    await expect(source).toHaveValue(stageUrl);
    await selectStageProject(page, /^overlay-caption ·/);
    await expect(source).toHaveValue(url);
    await page.reload();
    await expect(message).toHaveValue('Hello <b>{name}</b>');
    await expect(editor.getByRole('radio', { name: '10 s' })).toBeChecked();
    await expect(editor.getByRole('checkbox')).not.toBeChecked();
    await expect(source).toHaveValue(url);
    await expect(player.locator('[data-overlay-alert]')).toHaveCount(0);
    expect(await editor.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
  });
  await send.click();
  const output = player.locator('[data-overlay-alert]');
  await expect(output).toHaveAttribute('data-accent', 'pink');
  await expect(output.locator('strong')).toHaveText('Hello <b>Luna</b>');
  await expect(output.locator('b,canvas')).toHaveCount(0);
  await isolated.close();

  await test.step('choose the saved caption project for a cloud action', async () => {
    await openTab(page, 'Automations');
    await page.getByRole('tab', { name: /^Actions/ }).click();
    await page.locator('[data-guide="automation-new-record"]').click();
    await page.locator('.type-picker__card').filter({ hasText: /show alert/i }).click();
    const action = page.locator('.action-editor');
    const target = action.getByRole('combobox', { name: 'Target document' });
    await target.click();
    await page.getByRole('option', { name: 'overlay-caption', exact: true }).click();
    await action.getByRole('combobox', { name: 'Alert text' }).fill('Welcome');
    await action.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(action.getByRole('button', { name: 'Delete…' })).toBeEnabled();
  });
});

test('both Stage layouts open the isolated Studio without publishing a test to the browser source', async ({ page }) => {
  await openController(page);
  await installStage(page);
  const published: string[] = [];
  page.on('request', request => {
    if (request.method() === 'POST' && request.url().endsWith('/events')) published.push(request.method());
  });
  const studio = page.getByRole('dialog', { name: 'Stage Studio' });
  const preview = studio.getByRole('button', { name: 'Preview', exact: true });
  const edit = page.getByRole('button', { name: 'Stage Studio', exact: true });
  const frame = studio.locator('iframe[title="Stage Engine"]');

  await test.step('open the reviewed 3D card in Studio', async () => {
    await edit.click();
    await expect(frame).toHaveAttribute('sandbox', 'allow-scripts allow-downloads');
    await expect(preview).toBeEnabled();
    await preview.click();
    await page.keyboard.press('Escape');
    await expect(studio).toHaveCount(0);
  });
  await test.step('open a text layout under the same installed plugin', async () => {
    await newStageProject(page, 'New caption');
    await expect(page.locator('[data-caption-overlay]')).toBeVisible();
    await edit.click();
    await expect(preview).toBeEnabled();
    await preview.click();
    expect(published).toEqual([]);
  });
});
