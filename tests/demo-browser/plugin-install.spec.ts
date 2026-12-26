import { expect, test } from '@playwright/test';

// TikTools-app#524 PR 3 slice: the demo catalog lists the simulated plugins and
// the signed-review install lifecycle runs end to end — inspect, consent,
// job stages and the plugin appearing installed — with no network involved.
test.describe('simulated catalog installation', () => {
  test.setTimeout(90_000);

  test('installing a catalog plugin runs the review lifecycle into the installed list', async ({ page }) => {
    // Arrange: open the demo plugins workspace in standalone mode.
    await page.goto('/TikTools-app/demo/?locale=en#/plugins');
    const heading = page.getByRole('heading', { name: 'Plugins', exact: true }).first();
    await expect(heading).toBeVisible({ timeout: 15000 });

    await expect(page.getByRole('button', { name: 'Open overlay preview' })).toHaveCount(0);

    // Act: open the browse tab and pick the overlay plugin from the Cloud catalog.
    await page.getByRole('tab', { name: /browse|explore|discover/i }).first().click().catch(() => {});
    const row = page.getByText('Overlay Preview', { exact: false }).first();
    await expect(row).toBeVisible({ timeout: 15000 });
    await row.click();

    // Act: open the signed review from the registry details pane.
    const review = page.getByRole('button', { name: /review and install/i });
    await expect(review).toBeEnabled({ timeout: 15000 });
    await review.click();

    // Assert: the signed review opens with the fictional package details.
    const confirm = page.getByRole('button', { name: 'Install', exact: true });
    await expect(confirm).toBeVisible({ timeout: 15000 });

    // Act: consent and install.
    await confirm.click();

    // The editor opens only after successful installation and stays in the demo.
    const frame = page.locator('iframe[title="Configure alerts"]');
    await expect(frame).toHaveAttribute('sandbox', 'allow-same-origin', { timeout: 20000 });
    const editor = frame.contentFrame();
    const message = editor.getByRole('textbox', { name: 'Message' });
    const sample = editor.getByTestId('demo-alert-sample');
    const save = editor.getByRole('button', { name: 'Save alerts' });
    await expect(sample).toContainText('Sofía sent Rose!');
    await expect(sample).toHaveAttribute('data-stage', 'gift');
    const documentId = editor.getByRole('textbox', { name: 'Document ID' });
    await documentId.fill('../unsupported');
    await expect(save).toBeDisabled();
    await documentId.fill('demo-overlay');

    // A ranking alert owns its artwork independently of other events.
    const winner = editor.getByRole('button', { name: 'Winner', exact: true });
    await winner.click();
    await expect(sample).toContainText('Luna · 42');
    const image = editor.getByLabel(/Local image/);
    const file = { name: 'sample.png', mimeType: 'image/png' };
    await image.setInputFiles({ ...file, buffer: Buffer.from('<svg/>') });
    await expect(editor.getByRole('alert')).toContainText('static PNG');
    const pixel = await page.evaluate(() => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 24;
      canvas.getContext('2d')?.fillRect(0, 0, 24, 24);
      return canvas.toDataURL();
    });
    await image.setInputFiles({ ...file, buffer: Buffer.from(pixel.slice(pixel.indexOf(',') + 1), 'base64') });
    const artwork = sample.locator('img');
    await expect(artwork).toBeVisible();
    await editor.getByText('Right', { exact: true }).click();
    await editor.getByText('64 px', { exact: true }).click();
    await expect(sample).toHaveAttribute('data-position', 'right');
    await expect(artwork).toHaveAttribute('width', '64');
    await editor.getByRole('switch', { name: 'Sound' }).click();
    await editor.getByText('25%', { exact: true }).click();
    await editor.getByText('Chat', { exact: true }).first().click();
    await expect(sample).toHaveAttribute('data-stage', 'chat');
    await expect(artwork).toHaveCount(0);
    await expect(sample).toContainText('Luna: Hello TikTools!');
    await editor.getByText('Fade', { exact: true }).click();
    await editor.getByRole('switch', { name: 'Event badge' }).click();
    await expect(sample.locator('svg')).toHaveCount(0);
    await editor.getByText('Gift', { exact: true }).first().click();
    await message.fill('   ');
    await expect(save).toBeDisabled();
    const giftMessage = 'Thanks {name} for {gift}!';
    await message.fill(giftMessage);
    await editor.getByRole('button', { name: 'Pink' }).click();
    await expect(sample).toHaveAttribute('data-accent', 'pink');
    await expect(sample).toContainText('Thanks Sofía for Rose!');
    await editor.getByText('2 s', { exact: true }).click();
    await editor.getByRole('button', { name: 'Play test alert' }).click();
    await expect(sample).toBeVisible();
    await expect(sample).toHaveCount(0);
    await editor.getByText('Follow', { exact: true }).first().click();
    await expect(sample).toContainText('Welcome, Leo!');
    await message.fill('Hi, {name}!');
    await save.click();
    await expect(editor.getByText('Saved for this demo')).toBeVisible();
    await message.press('Escape');
    await expect(frame).toHaveCount(0);

    // Assert: the simulated job walks its stages to completion.
    await expect(page.getByText('Done', { exact: true }).first()).toBeVisible({ timeout: 20000 });

    // Assert: returning to the catalog marks the plugin as installed.
    await page.getByRole('button', { name: 'Back', exact: true }).first().click();
    const rowAgain = page.getByText('Overlay Preview', { exact: false }).first();
    await expect(rowAgain).toBeVisible({ timeout: 10000 });
    await expect(page.getByText('Installed', { exact: true }).first()).toBeVisible({ timeout: 10000 });

    // Reopening retrieves both rules. Closing abandons the unsaved reset.
    await page.getByRole('button', { name: 'Configure alerts' }).first().click();
    await expect(message).toHaveValue(giftMessage);
    await expect(documentId).toHaveValue('demo-overlay');
    const desktop = page.viewportSize();
    await page.setViewportSize({ width: 390, height: 740 });
    await expect(save).toBeVisible();
    const fits = await editor.locator('html').evaluate(root => root.scrollWidth <= root.clientWidth);
    expect(fits).toBe(true);
    await expect(sample).toHaveAttribute('data-accent', 'pink');
    await editor.getByText('Follow', { exact: true }).first().click();
    await expect(sample).toContainText('Hi, Leo!');
    await winner.click();
    await expect(artwork).toHaveAttribute('width', '64');
    await expect(sample).toHaveAttribute('data-position', 'right');
    await expect(editor.getByRole('switch', { name: 'Sound' })).toBeChecked();
    await editor.getByText('Transfer to desktop').click();
    const downloading = page.waitForEvent('download');
    await editor.getByRole('button', { name: 'Export JSON with images' }).click();
    const download = await downloading;
    expect(download.suggestedFilename()).toBe('demo-overlay.json');
    await editor.getByRole('button', { name: 'Remove image' }).click();
    await expect(artwork).toHaveCount(0);
    const open = editor.getByLabel('Open JSON as a draft');
    await documentId.fill('different');
    await open.setInputFiles(await download.path());
    await expect(editor.getByRole('alert')).toContainText('document ID');
    await expect(artwork).toHaveCount(0);
    await documentId.fill('demo-overlay');
    await open.setInputFiles(await download.path());
    await expect(artwork).toHaveAttribute('width', '64');
    await expect(sample).toHaveAttribute('data-position', 'right');
    await editor.getByText('Follow', { exact: true }).first().click();
    await editor.getByRole('button', { name: 'Restore defaults' }).click();
    await expect(sample).toContainText('Welcome, Leo!');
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
    await expect(alert.locator('[data-stage="follow"]')).toContainText('Leo followed!', { timeout: 40_000 });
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
