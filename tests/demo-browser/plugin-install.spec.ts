import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';

test.describe('Stage Alerts package installation', () => {
  test.setTimeout(90_000);

  async function installStage(page: Page) {
    // Arrange: open the demo plugins workspace in standalone mode.
    await page.goto('/remakelive-studio/demo/?locale=en&scenario=plugins#/plugins');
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
  }

  async function interceptClipboard(page: Page) {
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText(value: string) { document.body.dataset.copied = value; } },
      });
    });
  }

  async function localUrl(page: Page) {
    await page.getByRole('button', { name: 'Copy local URL' }).click();
    const local = await page.locator('body').getAttribute('data-copied');
    if (!local || !local.includes('/stage.html#stage-')) throw new Error('Missing output URL');
    return local;
  }

  test('installing a catalog plugin runs the review lifecycle into the installed list', async ({ page }) => {
    await installStage(page);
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
    await interceptClipboard(page);
    await page.getByRole('button', { name: 'Copy component' }).click();
    await expect(page.locator('body')).toHaveAttribute('data-copied', scene.components.Alert.source);
    const local = await localUrl(page);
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

  test('the standalone preview uses the selected Studio scene and respects the document filter', async ({ page }) => {
    await installStage(page);
    await page.setViewportSize({ width: 1780, height: 960 });
    const preview = page.getByRole('region', { name: 'Simulated overlay preview' });
    const player = preview.frameLocator('iframe').frameLocator('iframe');
    const target = preview.getByRole('textbox');
    const studio = page.frameLocator('iframe[title="Stage Engine"]');
    const trigger = page.getByRole('button', { name: 'Test', exact: true });
    const ready = { timeout: 15000 };

    await test.step('Start a custom project with listening off', async () => {
      await page.getByRole('button', { name: 'Open overlay preview' }).click();
      await page.locator('.stage-picker summary').click();
      await page.getByRole('button', { name: 'Scoreboard', exact: true }).click();
      await expect(trigger).toBeEnabled(ready);
      await expect(page.getByRole('button', { name: 'Listen', exact: true })).toHaveAttribute('aria-pressed', 'false');
      await expect(preview.locator('iframe')).toHaveCount(0);
      await studio.locator('.scene .pick[aria-label="gift"]').click(ready);
      await trigger.click();
      await expect(player.getByText('de Mateo Ríos')).toBeVisible(ready);
      expect(await preview.frameLocator('iframe').locator('body').evaluate(() => window.origin)).toBe('null');
    });

    await test.step('Replay the same cue and exclude mismatched documents', async () => {
      await expect(player.getByText('de Mateo Ríos')).toBeHidden(ready);
      await preview.getByRole('button', { name: 'Replay alert' }).click();
      await expect(player.getByText('de Mateo Ríos')).toBeVisible();
      await target.fill('overlay-2');
      await expect(preview.locator('iframe')).toHaveCount(0);
      await trigger.click();
      await expect(studio.frameLocator('iframe').getByText('de Mateo Ríos')).toBeVisible(ready);
      await expect(preview.locator('iframe')).toHaveCount(0);
      await target.fill('main');
      await trigger.click();
      await expect(player.getByText('de Mateo Ríos')).toBeVisible(ready);
      await page.getByRole('button', { name: 'Hide overlay preview' }).click();
      await expect(page.locator('.demo-stage-output')).toHaveCount(0);
      await page.getByRole('button', { name: 'Close demo controls' }).click();
      const workspace = page.locator('#app');
      await expect.poll(() => workspace.evaluate(node => node.clientWidth === innerWidth)).toBe(true);
      await expect(studio.locator('.scene.chosen .pick')).toHaveAttribute('aria-label', 'gift');
    });
  });

  test('two output tabs mirror the selected scene without restarting the first player', async ({ page, context }) => {
    await installStage(page);
    await interceptClipboard(page);
    const studio = page.frameLocator('iframe[title="Stage Engine"]');
    const selected = studio.locator('.scene.chosen .pick');
    const trigger = page.getByRole('button', { name: 'Test', exact: true });
    const first = await context.newPage();
    const second = await context.newPage();
    await page.setViewportSize({ width: 1024, height: 800 });
    const ready = { timeout: 15000 };

    await test.step('Choose a secondary scene and restore it after switching projects', async () => {
      await page.locator('.stage-picker summary').click();
      await page.getByRole('button', { name: 'Scoreboard', exact: true }).click();
      await studio.getByRole('button', { name: 'Contents', exact: true }).click(ready);
      await studio.locator('.scene .pick[aria-label="gift"]').click(ready);
      await expect(selected).toHaveAttribute('aria-label', 'gift');
      await page.getByRole('button', { name: 'Projects', exact: true }).click();
      await page.getByRole('button', { name: 'Tribuna Sur · main' }).click();
      await expect(selected).toHaveAttribute('aria-label', 'gift', ready);
    });

    await test.step('Join a second player and check both receive the selected gift', async () => {
      const local = await localUrl(page);
      await first.goto(local);
      const player = first.locator('iframe');
      await expect(player).toHaveCount(1, ready);
      await player.evaluate(node => node.setAttribute('data-original', 'yes'));
      await second.goto(local);
      await expect(second.locator('iframe')).toHaveCount(1, ready);
      await trigger.click();
      for (const tab of [first, second]) {
        await expect(tab.frameLocator('iframe').getByText('de Mateo Ríos')).toBeVisible();
      }
      await expect(player).toHaveAttribute('data-original', 'yes');
    });
  });
});

test('quick templates run only on request inside Automations', async ({ page }) => {
  await page.goto('/remakelive-studio/demo/?locale=en#/automations');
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

test('the editable starter stays inert until Run once, including at phone width', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 760 });
  await page.goto('/remakelive-studio/demo/?locale=en&scenario=automation#/automations');
  await page.getByRole('button', { name: 'Quick template' }).click();
  const studio = page.locator('.demo-template-studio');
  const source = studio.getByRole('textbox', { name: 'Alert.vue' });
  await expect(source).toHaveValue(/defineProps/);
  await expect(studio.locator('iframe')).toHaveCount(0);
  await source.fill('');
  await studio.getByRole('button', { name: 'Load example' }).click();
  await expect(studio.locator('iframe')).toHaveCount(0);
  const run = studio.getByRole('button', { name: 'Run once' });
  await expect(run).toBeInViewport();
  await run.click();
  const preview = studio.frameLocator('iframe').frameLocator('iframe');
  await expect(preview.locator('strong')).toHaveText('Luna sent Rose!', { timeout: 15000 });
  await source.fill('<template>Test</template>');
  await expect(studio.getByText('Untested changes')).toBeVisible();
  await expect(preview.locator('strong')).toHaveText('Luna sent Rose!');
});
