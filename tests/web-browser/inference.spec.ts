import { expect, test } from '@playwright/test';
import { manifests } from '@tiktools/browser-inference/models';
import { openController, openTab } from './workspace.ts';

for (const plugin of Object.values(manifests)) {
  test(`${plugin.name} keeps partial manual imports visible and checks file sizes on mobile`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await openController(page);
    await openTab(page, 'Plugins');
    const listing = page.locator('[data-plugin-id="' + plugin.id + '"]');
    const launch = listing.getByRole('button', { name: /^(Install|Open)$/ });
    const install = await launch.innerText() === 'Install';
    await launch.click();
    const panel = page.locator('[data-inference="' + plugin.id + '"]');
    const toggle = panel.getByRole('button', { name: /Manual import/ });
    const files = panel.getByRole('list', { name: 'Manual import' });
    const selected = files.getByRole('img', { name: 'Selected' });

    await test.step('show the model and download first, then open manual import by keyboard', async () => {
      await expect(panel).toContainText(plugin.model);
      await expect(panel.getByRole('button', { name: 'Download', exact: true })).toBeVisible();
      await expect(toggle).toHaveAttribute('aria-expanded', 'false');
      await toggle.press('Enter');
      await expect(files.getByRole('listitem')).toHaveCount(plugin.files.length);
      await expect(files.getByRole('img', { name: 'Missing' })).toHaveCount(plugin.files.length);
    });
    await test.step('keep matched files across selections without starting an incomplete model', async () => {
      const smallest = plugin.files.reduce((min, file) => file.size < min.size ? file : min);
      const file = { name: smallest.name, mimeType: 'application/octet-stream' };
      const picker = panel.locator('input[type=file]');
      await picker.setInputFiles({ ...file, buffer: Buffer.alloc(smallest.size) });
      await expect(selected).toHaveCount(1);
      await expect(toggle).toContainText('1 / ' + plugin.files.length);
      await picker.setInputFiles({ ...file, buffer: Buffer.alloc(0) });
      await expect(panel.getByRole('alert')).toBeVisible();
      await toggle.click();
      await expect(files).toBeHidden();
      await toggle.click();
      await expect(selected).toHaveCount(1);
      expect(await panel.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
    });

    if (install) {
      await panel.getByRole('button', { name: 'Uninstall' }).click();
      await expect(launch).toHaveText('Install');
    }
  });
}

test('a voice preview uses the chosen language, cancels and plays again without reloading', async ({ page }) => {
  // Keep the UI test offline. The package smoke test exercises the pinned F1 model separately.
  await page.route('**/inference-worker-*.js', route => route.fulfill({
    contentType: 'text/javascript',
    body: `
      self.onmessage = ({ data }) => {
        if (data.engine) return postMessage('ready');
        if (data.cancel) return postMessage('skipped');
        if (data.lang !== 'es') return postMessage('error');
        if (data.text === 'Espera') return postMessage({ synthesis: 25 });
        postMessage({ samples: new Float32Array(128), sampleRate: 44100 });
      };
    `,
  }));
  await openController(page);
  await openTab(page, 'Plugins');
  const launch = page.locator('[data-plugin-id="tts"]').getByRole('button', { name: /^(Install|Open)$/ });
  const install = await launch.innerText() === 'Install';
  await launch.click();
  const panel = page.locator('[data-inference="tts"]');
  await panel.getByRole('button', { name: 'Download', exact: true }).click();
  const message = panel.getByRole('textbox', { name: 'Test message' });
  await message.fill('Espera');
  await panel.getByRole('combobox').click();
  await page.getByRole('option', { name: 'Spanish', exact: true }).click();
  await expect(message).toHaveValue('Espera');
  const play = panel.getByRole('button', { name: 'Test', exact: true });
  await play.click();
  await expect(panel).toContainText('25%');
  await panel.getByRole('button', { name: 'Cancel' }).click();
  await expect(play).toBeEnabled();
  await message.fill('Hola');
  await play.click();
  await expect(panel).toContainText('Playback complete');
  await panel.getByRole('button', { name: 'Done', exact: true }).click();
  await launch.click();
  await expect(panel.getByRole('combobox')).toHaveValue('Spanish');
  await panel.getByRole('button', { name: 'Unload' }).click();
  if (install) await panel.getByRole('button', { name: 'Uninstall' }).click();
});
