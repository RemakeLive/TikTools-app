import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';

test.describe('Stage Alerts package installation', () => {
  test.setTimeout(90_000);

  test('installing a catalog plugin runs the review lifecycle into the installed list', async ({ page }) => {
    // Arrange: open the demo plugins workspace in standalone mode.
    await page.goto('/TikTools-app/demo/?locale=en&scenario=plugins#/plugins');
    const heading = page.getByRole('heading', { name: 'Plugins', exact: true }).first();
    await expect(heading).toBeVisible({ timeout: 15000 });

    await expect(page.getByRole('button', { name: 'Open overlay preview' })).toHaveCount(0);

    // Act: open the browse tab and pick the overlay plugin from the Cloud catalog.
    await page.getByRole('tab', { name: /browse|explore|discover/i }).first().click().catch(() => {});
    const row = page.getByText('Stage Alerts', { exact: false }).first();
    await expect(row).toBeVisible({ timeout: 15000 });
    await row.click();

    // Act: open the install review from the registry details pane.
    const review = page.getByRole('button', { name: /review and install/i });
    await expect(review).toBeEnabled({ timeout: 15000 });
    await review.click();

    // Assert: the review identifies the unsigned desktop release.
    const confirm = page.getByRole('button', { name: 'Install', exact: true });
    await expect(confirm).toBeVisible({ timeout: 15000 });

    // Act: consent and install.
    const workspace = page.locator('[data-guide="plugin-workspace"] [data-demo-alert-return]');
    const top = await workspace.evaluate(node => node.getBoundingClientRect().top);
    await confirm.click();
    await expect(page.locator('.plugin-jobs')).toHaveCSS('position', 'fixed');
    expect(await workspace.evaluate(node => node.getBoundingClientRect().top)).toBe(top);

    // The editor opens only after successful installation and stays in the demo.
    const frame = page.locator('iframe[title="Configure alerts"]');
    await expect(frame).toHaveAttribute('sandbox', 'allow-scripts', { timeout: 20000 });
    const editor = frame.contentFrame();
    const message = editor.locator('#message');
    const sample = editor.locator('article');
    const save = editor.locator('#save');
    const trigger = editor.locator('#trigger');
    const status = editor.locator('output');
    await expect(editor.getByRole('heading', { name: 'Stage Alerts' })).toBeVisible();
    await expect(sample).toContainText('Luna sent Rose!');
    await expect(sample).toHaveAttribute('data-stage', 'gift');
    const documentId = editor.locator('#document');
    await documentId.fill('../unsupported');
    await save.click();
    await expect(status).toContainText('Check the document');
    await documentId.fill('demo-overlay');
    await trigger.selectOption('winner');
    await expect(sample).toContainText('Luna · 42');
    const image = editor.locator('#image');
    const file = { name: 'sample.png', mimeType: 'image/png' };
    await image.setInputFiles({ ...file, buffer: Buffer.from('<svg/>') });
    await expect(status).toContainText('static PNG');
    const pixel = await page.evaluate(() => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 24;
      canvas.getContext('2d')?.fillRect(0, 0, 24, 24);
      return canvas.toDataURL();
    });
    await image.setInputFiles({ ...file, buffer: Buffer.from(pixel.slice(pixel.indexOf(',') + 1), 'base64') });
    const artwork = sample.locator('img');
    await expect(artwork).toBeVisible();
    await editor.locator('#position').selectOption('right');
    await editor.locator('#image-size').selectOption('64');
    await expect(sample).toHaveAttribute('data-position', 'right');
    await expect(artwork).toHaveAttribute('width', '64');
    await editor.locator('#sound').check();
    await editor.locator('#volume').selectOption('25');
    await trigger.selectOption('chat');
    await expect(sample).toHaveAttribute('data-stage', 'chat');
    await expect(artwork).toBeHidden();
    await expect(sample).toContainText('Luna: Hello!');
    await editor.locator('#motion').selectOption('fade');
    await editor.locator('#badge').uncheck();
    await expect(sample.locator('small')).toBeHidden();
    await trigger.selectOption('gift');
    await message.fill('   ');
    await expect(sample).toBeHidden();
    const giftMessage = 'Thanks {name} for {gift}!';
    await message.fill(giftMessage);
    await editor.locator('#accent').selectOption('pink');
    await expect(sample).toHaveAttribute('data-accent', 'pink');
    await expect(sample).toContainText('Thanks Luna for Rose!');
    await editor.locator('#seconds').selectOption('2');
    await editor.locator('#preview').click();
    await expect(sample).toBeVisible();
    await expect(sample).toBeHidden();
    await trigger.selectOption('follow');
    await expect(sample).toContainText('Welcome, Luna!');
    await message.fill('Hi, {name}!');
    await save.click();
    await expect(status).toContainText('Saved · demo-overlay');
    await message.press('Escape');
    await expect(frame).toHaveCount(0);
    await expect(page.locator('.plugin-jobs')).toHaveCount(0, { timeout: 10000 });

    // Assert: returning to the catalog marks the plugin as installed.
    await page.getByRole('button', { name: 'Back', exact: true }).first().click();
    const rowAgain = page.locator('[data-guide="plugin-workspace"]').getByText('Stage Alerts', { exact: true });
    await expect(rowAgain).toBeVisible({ timeout: 10000 });
    await expect(page.getByText('Installed', { exact: true }).first()).toBeVisible({ timeout: 10000 });

    // Reopening retrieves both rules. Closing abandons the unsaved draft.
    await page.getByRole('button', { name: 'Configure alerts' }).first().click();
    await expect(message).toHaveValue(giftMessage);
    await expect(documentId).toHaveValue('demo-overlay');
    const desktop = page.viewportSize();
    await page.setViewportSize({ width: 390, height: 740 });
    await expect(save).toBeVisible();
    const fits = await editor.locator('html').evaluate(root => root.scrollWidth <= root.clientWidth);
    expect(fits).toBe(true);
    await expect(sample).toHaveAttribute('data-accent', 'pink');
    await trigger.selectOption('follow');
    await expect(sample).toContainText('Hi, Luna!');
    await trigger.selectOption('winner');
    await expect(artwork).toHaveAttribute('width', '64');
    await expect(sample).toHaveAttribute('data-position', 'right');
    await expect(editor.locator('#sound')).toBeChecked();
    await editor.locator('summary').click();
    const downloading = page.waitForEvent('download');
    await editor.getByRole('button', { name: 'Export JSON' }).click();
    const download = await downloading;
    expect(download.suggestedFilename()).toBe('demo-overlay.json');
    await editor.getByRole('button', { name: 'Remove image' }).click();
    await expect(artwork).toBeHidden();
    const open = editor.locator('#import');
    await documentId.fill('different');
    await open.setInputFiles(await download.path());
    await expect(status).toContainText('document ID');
    await expect(artwork).toBeHidden();
    await documentId.fill('demo-overlay');
    await open.setInputFiles(await download.path());
    await expect(artwork).toHaveAttribute('width', '64');
    await expect(sample).toHaveAttribute('data-position', 'right');
    await trigger.selectOption('follow');
    await message.fill('Unsaved draft');
    await message.press('Escape');
    await expect(frame).toHaveCount(0);
    if (desktop) await page.setViewportSize(desktop);
    const openPreview = page.getByRole('button', { name: 'Open overlay preview' });
    await expect(openPreview).toBeVisible();
    await openPreview.click();
    const preview = page.getByRole('region', { name: 'Simulated overlay preview' });
    await expect(preview).toContainText('Waiting for a configured overlay event');

    // Assert: the plugin-owned automation templates joined the catalog with
    // the install, gated behind it — they do not exist without the plugin.
    // Navigate in-app: a second full page load would boot a fresh memory-host
    // instance and lose the simulated install.
    await preview.getByRole('button', { name: 'From template…', exact: true }).click();
    await expect(page.getByText('Rule templates', { exact: true }).first()).toBeVisible({ timeout: 10000 });
    await expect(page.getByText('Gift alert on overlays', { exact: true })).toBeVisible({ timeout: 10000 });
    await expect(page.getByText('Ranking winner on overlays', { exact: true })).toBeVisible();
    const follow = page.getByText('Follow alert on overlays', { exact: true });
    await expect(follow).toBeVisible({ timeout: 10000 });
    await follow.click();
    await page.getByRole('dialog').locator('input[type=text]').last().fill('demo-overlay');
    await page.getByRole('button', { name: 'Create event and actions' }).click();
    const confirmEnablement = async (name: string) => {
      const toggle = page.getByRole('switch', { name });
      await expect(toggle).toBeVisible();
      await toggle.click();
      await page.getByRole('button', { name: 'Confirm change' }).click();
      await expect(toggle).toBeChecked();
    };
    await confirmEnablement('Enable Follow alert on overlays');
    await page.getByText(/Actions \(5\)/).first().click();
    await confirmEnablement('Enable Show alert');
    await page.getByRole('button', { name: 'Open demo controls' }).click();

    // A scripted follow triggers the configured action and updates the local preview.
    await page.getByRole('button', { name: 'Play', exact: true }).click();
    const playback = page.getByTestId('demo-playback-alert');
    await expect(playback).toContainText('Thanks Sofía for Rose!', { timeout: 20000 });
    await expect(playback).toHaveAttribute('data-accent', 'pink');
    const alert = preview.getByTestId('demo-overlay-alert');
    const output = alert.locator('iframe').contentFrame();
    await expect(output.locator('[data-stage="follow"]')).toContainText('Leo followed!', { timeout: 40_000 });
    await expect(alert).toContainText('demo-overlay');

    const target = preview.getByRole('textbox', { name: /Document ID/ });
    await target.fill('another-document');
    await expect(alert).toHaveCount(0);
    await target.fill('demo-overlay');
    await expect(alert).toContainText('demo-overlay');

    await page.getByRole('button', { name: 'Pause', exact: true }).click();
    await expect(alert).toHaveCount(0, { timeout: 10_000 });
  });
});

test('preinstalled Stage Alerts plays one local cue per audible preview', async ({ page }) => {
  await page.addInitScript(() => {
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (when) {
      const root = document.documentElement;
      root.dataset.cues = String(Number(root.dataset.cues ?? 0) + 1);
      start.call(this, when);
    };
  });
  await page.goto('/TikTools-app/demo/?locale=en#/plugins');
  await page.getByRole('link', { name: 'Stage Alerts', exact: true }).click();

  const editor = page.frameLocator('iframe[title="Configure alerts"]');
  await editor.locator('#message').fill('Hello {name}');
  await editor.locator('#sound').check();
  await editor.locator('#volume').selectOption('25');
  await editor.locator('#preview').click();
  const root = page.locator('html');
  await expect(root).toHaveAttribute('data-cues', '1');
  await editor.locator('#sound').uncheck();
  await editor.locator('#save').click();
  await expect(editor.locator('output')).toContainText('Saved');
  await editor.locator('#message').press('Escape');

  await page.getByRole('button', { name: 'Open overlay preview' }).click();
  await page.getByRole('button', { name: 'Replay alert' }).click();
  const monitor = page.getByTestId('demo-overlay-alert').locator('iframe');
  await expect(monitor).toHaveAttribute('sandbox', 'allow-same-origin');
  await expect(monitor.contentFrame().locator('[data-stage="gift"]')).toContainText('Hello Luna');
  await expect(root).toHaveAttribute('data-cues', '1');
});

test('a sandboxed standalone demo displays an alert without access to nested frame documents', async ({ page }) => {
  await page.route('**/opaque-demo.html', route => route.fulfill({
    contentType: 'text/html',
    body: '<iframe sandbox="allow-scripts" width="1120" height="780" src="/TikTools-app/demo/?locale=en#/plugins"></iframe>',
  }));
  await page.goto('/opaque-demo.html');
  const demo = page.frameLocator('iframe');
  await demo.getByRole('link', { name: 'Stage Alerts', exact: true }).click();

  const editor = demo.frameLocator('iframe[title="Configure alerts"]');
  await editor.locator('#preview').click();
  await editor.locator('#message').press('Escape');
  await demo.getByRole('button', { name: 'Open overlay preview' }).click();
  const output = demo.getByTestId('demo-overlay-alert');
  await expect(output.locator('[data-stage="gift"]')).toContainText('Luna sent Rose!');
});

test('quick templates run only on request and export to a Stage Engine project', async ({ page }) => {
  await page.goto('/TikTools-app/demo/?locale=en#/automations');
  await page.getByRole('button', { name: 'Quick template' }).click();
  const dialog = page.getByRole('dialog');
  const studio = dialog.getByRole('link', { name: /Full editor/ });
  await expect(studio).toHaveAttribute('target', '_blank');
  await expect(studio).toHaveAttribute('href', 'https://remakelive.github.io/stage-engine/#overlay');
  const source = dialog.getByRole('textbox', { name: 'Alert.vue' });
  const run = dialog.getByRole('button', { name: 'Run once' });
  const preview = dialog.frameLocator('iframe').frameLocator('iframe');
  await expect(preview.locator('strong')).toHaveText('Luna sent Rose!', { timeout: 15000 });
  const template = [
    '<script setup>',
    'defineProps({ text: String })',
    'document.body.dataset.calls = Number(document.body.dataset.calls || 0) + 1',
    '</script>',
    '<template><b>{{ text }}</b></template>',
    '<style scoped>b { color: #abcdef }</style>',
  ].join('\n');
  await source.fill(template);
  await dialog.getByRole('button', { name: 'Follow', exact: true }).click();
  await expect(preview.locator('strong')).toHaveText('Luna sent Rose!');
  await run.click();
  await expect(preview.locator('b')).toHaveText('Welcome, Luna!', { timeout: 15000 });
  await expect(preview.locator('b')).toHaveCSS('color', 'rgb(171, 205, 239)');
  await expect(preview.locator('body')).toHaveAttribute('data-calls', '1');
  expect(await preview.locator('body').evaluate(() => window.origin)).toBe('null');
  await expect(page.locator('body')).not.toHaveAttribute('data-calls', '1');
  const downloading = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'Download project' }).click();
  const file = await downloading;
  expect(file.suggestedFilename()).toBe('stage-alert.json');
  const scene = JSON.parse(await readFile(await file.path(), 'utf8'));
  expect(scene.components.Alert.source).toBe(template);
  expect(scene.scenes[0].layers[0].props.text).toBe('Welcome, Luna!');
  await source.fill('<script setup>throw new Error("Preview failed")</script><template><b /></template>');
  await run.click();
  await expect(dialog.getByRole('alert')).toContainText('Preview failed');
  await source.fill('<script setup>const =</script>');
  await run.click();
  await expect(dialog.getByRole('alert')).toBeVisible({ timeout: 15000 });
});
