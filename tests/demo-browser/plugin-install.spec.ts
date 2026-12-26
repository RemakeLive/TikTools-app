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
    await confirm.click();
    await expect(page).toHaveURL(/plugins\/tiktools.stage-alerts\/alerts$/);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Listen', exact: true })).toHaveCount(0);

    // Create the first project, test it and save from the full isolated editor.
    const studio = page.frameLocator('iframe[title="Stage Engine"]');
    const trigger = page.getByRole('button', { name: 'Test', exact: true });
    await page.locator('[data-kind="gift"]').click();
    await page.locator('.stage-play').click();
    await expect(trigger).toBeEnabled({ timeout: 20000 });
    const title = studio.locator('.project-title input');
    await expect(title).toHaveValue('Gift');
    await studio.getByRole('button', { name: 'Project', exact: true }).click();
    await expect(studio.locator('#project-menu')).toBeVisible();
    await expect(studio.locator('.examples')).toHaveCount(0);
    await studio.getByRole('button', { name: 'Project', exact: true }).click();
    await title.fill('My overlay');
    await title.blur();
    await trigger.click();
    await expect(studio.frameLocator('iframe').getByText('Luna sent Rose!')).toBeVisible();
    const downloading = page.waitForEvent('download');
    await title.press('Control+s');
    const file = await downloading;
    const scene = JSON.parse(await readFile(await file.path(), 'utf8'));
    expect(scene.name).toBe('My overlay');
    expect(scene.components.Alert.source).toContain('<template>');

    // The browser-only URL carries a random channel id, never source code or event data.
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText(value: string) { document.body.dataset.copied = value; } },
      });
    });
    await page.getByRole('button', { name: 'Copy component' }).click();
    await expect(page.locator('body')).toHaveAttribute('data-copied', scene.components.Alert.source);
    await page.getByRole('button', { name: 'Copy local URL' }).click();
    const local = await page.locator('body').getAttribute('data-copied');
    if (!local || !local.includes('/stage.html#stage-')) throw new Error('Missing output URL');
    const output = await page.context().newPage();
    await output.goto(local);
    await expect(output.locator('iframe')).toHaveCount(1, { timeout: 15000 });
    await trigger.click();
    await expect(output.frameLocator('iframe').getByText('Luna sent Rose!')).toBeVisible();
    await output.close();

    // Independent documents and opt-in listeners survive project switches.
    const listen = page.getByRole('button', { name: 'Listen', exact: true });
    await listen.click();
    await page.getByRole('button', { name: 'Projects', exact: true }).click();
    await page.locator('[data-kind="follow"]').click();
    await page.locator('.stage-play').click();
    await expect(title).toHaveValue('Follow', { timeout: 15000 });
    await expect(studio.frameLocator('iframe').getByText('Welcome, Luna!')).toBeVisible();
    await page.getByRole('button', { name: 'My overlay · main' }).click();
    await expect(title).toHaveValue('My overlay', { timeout: 15000 });
  });
});

test('quick templates run only on request inside Automations', async ({ page }) => {
  await page.goto('/TikTools-app/demo/?locale=en#/automations');
  await page.getByRole('button', { name: 'Quick template' }).click();
  const dialog = page.locator('.demo-template-studio');
  await expect(dialog.locator('textarea')).toHaveCount(1);
  await expect(dialog.locator('iframe')).toHaveCount(0);
  const source = dialog.getByRole('textbox', { name: 'Alert.vue' });
  const run = dialog.getByRole('button', { name: 'Run once' });
  const preview = dialog.frameLocator('iframe').frameLocator('iframe');
  const template = [
    '<script setup>',
    'defineProps({ text: String })',
    'document.body.dataset.calls = Number(document.body.dataset.calls || 0) + 1',
    '</script>',
    '<template><b>{{ text }}</b></template>',
    '<style scoped>b { color: #abcdef }</style>',
  ].join('\n');
  await source.fill(template);
  await run.click();
  await expect(preview.locator('b')).toHaveText('Luna sent Rose!', { timeout: 15000 });
  await expect(preview.locator('b')).toHaveCSS('color', 'rgb(171, 205, 239)');
  await expect(preview.locator('body')).toHaveAttribute('data-calls', '1');
  expect(await preview.locator('body').evaluate(() => window.origin)).toBe('null');
  await expect(page.locator('body')).not.toHaveAttribute('data-calls', '1');
  await source.fill('<script setup>throw new Error("Preview failed")</script><template><b /></template>');
  await run.click();
  await expect(dialog.getByRole('alert')).toContainText('Preview failed');
  await source.fill('<script setup>const =</script>');
  await run.click();
  await expect(dialog.getByRole('alert')).toBeVisible({ timeout: 15000 });
});
