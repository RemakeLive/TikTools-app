import { expect, test, type Page } from '@playwright/test';
import { installEngine, installStage, openController } from './workspace.ts';

async function startGuide(page: Page, category: string, id: string) {
  await page.locator('.app-menu-bar').getByText('Help', { exact: true }).click();
  await page.getByText('Guides and tutorials', { exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Guides and tutorials' });
  const handbook = dialog.getByRole('link', { name: 'Web guide' });
  await expect(handbook).toHaveAttribute('href', '../en/user/web-app.html');
  await dialog.locator('.tutorial-catalog__category-card').filter({ hasText: category }).click();
  await dialog.locator('[data-tutorial-id="' + id + '"]').click();
  const section = id === 'webEvents' ? 'rule' : id === 'webStageAlerts' ? 'stage' : 'actions';
  await expect(handbook).toHaveAttribute('href', '../en/user/web-app.html#' + section);
  await dialog.locator('.tutorial-catalog__start').click();
}

async function finishGuide(page: Page, steps: number) {
  const popover = page.locator('.ui-tour-popover.tiktools-guide');
  for (let index = 1; index <= steps; index++) {
    await expect(popover.locator('.ui-tour-progress')).toHaveText(index + ' of ' + steps);
    await popover.locator('.ui-tour-next').click();
  }
  await expect(popover).toHaveCount(0);
}

function trackWrites(page: Page) {
  const writes: string[] = [];
  page.on('request', request => {
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(request.method())) writes.push(new URL(request.url()).pathname);
  });
  return writes;
}

test('the hosted chat guide opens a disabled draft without saving or firing a rule', async ({ page }) => {
  await openController(page);
  const writes = trackWrites(page);
  await startGuide(page, 'Automations', 'webEvents');
  await finishGuide(page, 7);
  await expect(page.locator('.event-editor__enable')).not.toBeChecked();
  expect(writes).toEqual([]);
});

test('the hosted speech guide switches to Actions before opening a draft on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 850 });
  await openController(page);
  await installEngine(page, 'tts');
  const writes = trackWrites(page);
  await startGuide(page, 'Automations', 'webSpeak');
  await expect(page.locator('[data-guide="automation-new-record"]')).toHaveAccessibleName(/New action/);
  await finishGuide(page, 4);
  await expect(page.locator('.action-editor')).toContainText('Speak aloud');
  expect(writes).toEqual([]);
});

test('the Stage Alerts guide explains an open overlay without sending a test or rotating the source', async ({ page }) => {
  await openController(page);
  await installStage(page);
  const writes = trackWrites(page);
  await startGuide(page, 'Plugins', 'webStageAlerts');
  await finishGuide(page, 6);
  expect(writes).toEqual([]);
});

test('a phone can rehearse connection controls without contacting the LIVE relay', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await openController(page);
  const writes = trackWrites(page);
  const liveRequests: string[] = [];
  page.on('request', request => {
    const path = new URL(request.url()).pathname;
    if (path.startsWith('/v1/live/')) liveRequests.push(path);
  });
  await page.locator('.app-menu-bar').getByText('Help', { exact: true }).click();
  await page.getByText('Guides and tutorials', { exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Guides and tutorials' });
  await dialog.locator('input[type="search"]').fill('TikTok LIVE');
  await dialog.locator('[data-tutorial-id="webConnection"]').click();
  const scene = dialog.locator('.rm-guide-scene');
  const advance = scene.getByRole('button');
  await expect(advance).toHaveAccessibleName(/luna_live/);
  await advance.focus();
  await advance.press('Enter');
  await expect(scene.locator('[data-active]')).toHaveAttribute('data-kind', 'search');
  await expect(advance).toBeFocused();
  await advance.click();
  await expect(scene.locator('[data-active]')).toHaveAttribute('data-kind', 'toggle');
  await advance.click();
  await expect(scene.locator('[data-active]')).toHaveAttribute('data-kind', 'button');
  await advance.click();
  await expect(advance).toHaveAccessibleName(/luna_live/);
  expect(liveRequests).toEqual([]);
  expect(await scene.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  expect(writes).toEqual([]);
});
