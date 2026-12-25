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
    const row = page.getByText('Event Gateway & Overlays', { exact: false }).first();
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

    // Assert: the simulated job walks its stages to completion.
    await expect(page.getByText('Done', { exact: true }).first()).toBeVisible({ timeout: 20000 });

    // Assert: returning to the catalog marks the plugin as installed.
    await page.getByRole('button', { name: 'Back', exact: true }).first().click();
    const rowAgain = page.getByText('Event Gateway & Overlays', { exact: false }).first();
    await expect(rowAgain).toBeVisible({ timeout: 10000 });
    await expect(page.getByText('Installed', { exact: true }).first()).toBeVisible({ timeout: 10000 });

    const openPreview = page.getByRole('button', { name: 'Open overlay preview' });
    await expect(openPreview).toBeVisible();
    await openPreview.click();
    const preview = page.getByRole('region', { name: 'Simulated overlay preview' });
    await expect(preview).toContainText('Waiting for a configured overlay event');

    // Assert: the plugin-owned automation templates joined the catalog with
    // the install, gated behind it — they do not exist without the plugin.
    // Navigate in-app: a second full page load would boot a fresh memory-host
    // instance and lose the simulated install.
    await page.getByText('Automations', { exact: true }).first().click();
    await page.getByRole('button', { name: 'From template…', exact: true }).click();
    await expect(page.getByText('Rule templates', { exact: true }).first()).toBeVisible({ timeout: 10000 });
    await expect(page.getByText('Gift alert on overlays', { exact: true })).toBeVisible({ timeout: 10000 });
    const follow = page.getByText('Follow alert on overlays', { exact: true });
    await expect(follow).toBeVisible({ timeout: 10000 });
    await follow.click();
    await page.locator('input[type=text]').last().fill('demo-overlay');
    await page.getByRole('button', { name: 'Create event and actions' }).click();
    const confirmEnablement = async (name: string) => {
      const toggle = page.getByRole('switch', { name });
      await expect(toggle).toBeVisible();
      await toggle.click();
      await page.getByRole('button', { name: 'Confirm change' }).click();
      await expect(toggle).toBeChecked();
    };
    await confirmEnablement('Enable Follow alert on overlays');
    // The floating demo dock can cover the final action row at shorter desktop
    // viewports. Use its actual close/reopen controls, as a visitor would.
    await page.getByRole('button', { name: 'Close demo controls' }).click();
    await page.getByText(/Actions \(5\)/).first().click();
    await confirmEnablement('Enable Show alert');
    await page.getByRole('button', { name: 'Open demo controls' }).click();

    // A scripted follow triggers the configured action and updates the local preview.
    await page.getByRole('button', { name: 'Play', exact: true }).click();
    const alert = preview.getByTestId('demo-overlay-alert');
    await expect(alert).toContainText('demo-overlay', { timeout: 40_000 });
    await expect(alert).toContainText('leo followed!');
    await page.getByRole('button', { name: 'Pause', exact: true }).click();
    await expect(alert).toHaveCount(0, { timeout: 10_000 });
  });
});
