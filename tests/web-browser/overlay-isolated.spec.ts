import { expect, test, type Page } from '@playwright/test';
import {
  createControllerLogin, installStage, newStageProject, openStageSource, openTab, selectStageProject, stageProject,
} from './workspace.ts';

// The stale-save scenario revokes this login, so keep it separate from other specs.
const openOverlayController = createControllerLogin();
async function signInAndInstall(page: Page) {
  await openOverlayController(page);
  await installStage(page);
}

test('an isolated overlay context receives Test alerts and reconnects after reload', async ({ page, browser }) => {
  await signInAndInstall(page);
  const overlayUrl = await page.locator('[data-overlay-url] input').inputValue();
  expect(overlayUrl).toContain('overlay.html#token=');
  expect(overlayUrl).not.toContain('Bearer');

  const isolated = await browser.newContext();
  const overlay = await isolated.newPage();
  await overlay.goto(overlayUrl);
  await expect(overlay.locator('body')).toHaveAttribute('data-ready', 'true');
  const preview = page.frameLocator('iframe[data-overlay-preview]');
  await expect(preview.locator('body')).toHaveAttribute('data-ready', 'true');
  const idle = page.locator('[data-stage-idle]');
  const draftTab = page.getByRole('tab', { name: 'Preview' });
  const outputTab = page.getByRole('tab', { name: 'Overlay output' });
  await expect(page.locator('[data-plugin-frame]')).toBeVisible();
  await expect(page.locator('[data-overlay-preview]')).toBeHidden();
  await draftTab.press('ArrowRight');
  await expect(outputTab).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('[data-plugin-frame]')).toBeHidden();
  await expect(page.locator('[data-overlay-preview]')).toBeVisible();
  await expect(idle).toContainText('Waiting for an alert');
  await outputTab.press('ArrowLeft');
  await expect(overlay.locator('body')).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await expect(page.locator('iframe[data-plugin-frame]')).toHaveCSS('color-scheme', 'normal');
  await expect(page.locator('[data-overlay-url] input')).toHaveAttribute('type', 'password');
  const rose = '[data-gift="rose"] canvas';
  const draft = page.frameLocator('[data-plugin-frame]');
  const canvas = await draft.locator(rose).elementHandle();
  const message = page.getByLabel('Alert message');
  const original = await message.inputValue();
  await message.fill('Thank you, {name}');
  await expect(draft.locator('strong')).toHaveText('Thank you, Luna');
  expect(await canvas.evaluate(node => node.isConnected)).toBe(true);
  await message.fill(original);
  await page.locator('[data-overlay-test]').getByRole('button').click();
  await expect(overlay.locator('[data-overlay-alert] strong')).toHaveText('Luna sent Rose!');

  await outputTab.click();
  await expect(preview.locator('[data-overlay-alert] strong')).toHaveText('Luna sent Rose!');
  await expect(idle).toBeHidden();
  await expect(overlay.locator(rose)).toBeVisible();
  await expect(preview.locator(rose)).toBeVisible();
  await draftTab.click();
  await expect(draft.locator(rose)).toBeVisible();
  await expect(draft.locator('#plugin-alert [data-stage]')).toHaveAttribute('data-stage', 'gift');
  await overlay.reload();
  await expect(overlay.locator('body')).toHaveAttribute('data-ready', 'true');
  await expect(overlay.locator('[data-overlay-alert]')).toHaveCount(0);
  await page.locator('[data-overlay-test]').getByRole('button').click();
  await expect(overlay.locator('[data-overlay-alert] strong')).toHaveText('Luna sent Rose!');
  await openStageSource(page);
  await page.locator('[data-overlay-rotate]').getByRole('button').click();
  await expect(page.locator('[data-overlay-url] input')).not.toHaveValue(overlayUrl);
  const rotated = await page.locator('[data-overlay-url] input').inputValue();
  await overlay.goto(rotated);
  await overlay.reload();
  await expect(overlay.locator('body')).toHaveAttribute('data-ready', 'true');
  await expect(overlay.locator('[data-overlay-alert]')).toHaveCount(0);
  await page.locator('[data-overlay-test]').getByRole('button').click();
  await expect(overlay.locator('[data-overlay-alert] strong')).toHaveText('Luna sent Rose!');
  await outputTab.click();
  const alertExpiryLimit = 8000;
  await expect(idle).toBeVisible({ timeout: alertExpiryLimit });
  await expect(preview.locator('[data-overlay-alert]')).toHaveCount(0);
  await draftTab.click();
  await expect(draft.locator(rose)).toBeVisible();
  await isolated.close();
});

test('a revoked or invalid overlay token renders nothing and exposes no data', async ({ page, browser }) => {
  await signInAndInstall(page);
  const overlayUrl = await page.locator('[data-overlay-url] input').inputValue();
  await openStageSource(page);
  await page.locator('[data-overlay-revoke]').getByRole('button').click();
  await expect(page.getByRole('status', { name: 'RemakeLive Studio web' })).toHaveText('Overlay token revoked.');

  const isolated = await browser.newContext();
  const overlay = await isolated.newPage();
  await overlay.goto(overlayUrl);
  await expect(page.locator('[data-overlay-test] button')).toBeDisabled();
  await page.locator('[data-overlay-copy] button').click();
  await page.locator('[data-overlay-test] button').click();
  await page.getByRole('tab', { name: 'Overlay output' }).click();
  await expect(page.frameLocator('[data-overlay-preview]').locator('[data-overlay-alert]')).toBeVisible();
  await expect(overlay.locator('[data-overlay-alert]')).toHaveCount(0);
  await expect(overlay.locator('body')).not.toContainText('Luna sent Rose!');
  await expect(overlay.locator('body')).not.toContainText('creator@example.test');

  const invalid = await isolated.newPage();
  await invalid.goto('/remakelive-studio/app/overlay.html#token=deadbeef&relay=http://127.0.0.1:4180');
  await expect(invalid.locator('[data-overlay-alert]')).toHaveCount(0);
  await expect(invalid.locator('body')).not.toContainText('preferences');
  await isolated.close();
});

test('a configured follow template reaches the preview and an isolated player on mobile', async ({ page, browser }) => {
  await page.setViewportSize({ width: 320, height: 760 });
  await signInAndInstall(page);
  const url = await page.locator('[data-overlay-url] input').inputValue();
  const isolated = await browser.newContext();
  const overlay = await isolated.newPage();
  await overlay.goto(url);
  await expect(overlay.locator('body')).toHaveAttribute('data-ready', 'true');
  await page.getByRole('radio', { name: 'Follow' }).click();
  const message = page.getByLabel('Alert message');
  await message.fill('Welcome <b>guest</b>');
  await message.evaluate(input => {
    if (input instanceof HTMLInputElement) input.setSelectionRange(11, 16);
  });
  await page.getByRole('button', { name: 'Insert {name}' }).click();
  await expect(message).toBeFocused();
  await expect(message).toHaveValue('Welcome <b>{name}</b>');
  const plugin = page.frameLocator('[data-plugin-frame]');
  await expect(plugin.locator('[data-stage="follow"] strong')).toHaveText('Welcome <b>Luna</b>');
  await expect(overlay.locator('[data-overlay-alert]')).toHaveCount(0);
  await page.locator('[data-overlay-test] button').click();
  await expect(overlay.locator('[data-stage="follow"] strong')).toHaveText('Welcome <b>Luna</b>');
  await expect(overlay.locator('b')).toHaveCount(0);
  const stage = page.locator('[data-stage-alerts]');
  await openStageSource(page);
  await expect(stage.locator('[data-overlay-url] input')).toBeVisible();
  expect(await stage.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await isolated.close();
});

async function connectLocalLive(page: Page) {
  await openTab(page, 'Connections');
  await page.getByRole('textbox', { name: 'Creator', exact: true }).fill('local-test');
  const response = page.waitForResponse(res =>
    res.url() === 'http://127.0.0.1:4180/v1/live/tiktok' && res.request().method() === 'POST');
  await page.getByRole('button', { name: 'Connect', exact: true }).click();
  const stream = await response;
  expect(stream.status()).toBe(200);
  expect(await stream.headerValue('content-type')).toContain('application/x-ndjson');
  const request = stream.request();
  expect((await request.headerValue('authorization'))?.startsWith('Bearer ')).toBe(true);
  expect(await request.headerValue('cookie') === null).toBe(true);
  expect(request.postData() === JSON.stringify({ uniqueId: 'local-test' })).toBe(true);
  await expect(page.getByRole('log')).toBeVisible();
}

test('only opted-in fresh chat from the account backend reaches Stage', async ({ page, browser }) => {
  const posts: unknown[] = [];
  page.on('request', request => {
    if (request.method() === 'POST' && request.url().endsWith('/events')) posts.push(request.postDataJSON());
  });
  await signInAndInstall(page);
  const url = await page.locator('[data-overlay-url] input').inputValue();
  const isolated = await browser.newContext();
  const overlay = await isolated.newPage();
  await overlay.goto(url);
  await expect(overlay.locator('body')).toHaveAttribute('data-ready', 'true');
  await page.getByRole('radio', { name: 'Chat' }).click();
  await page.getByLabel('Alert message').fill('{name} says {message}');
  const listen = page.getByRole('checkbox', { name: 'Send new events to the overlay' });
  const disconnect = page.getByRole('button', { name: 'Disconnect', exact: true });
  const feed = page.getByRole('log');
  await test.step('see the first chat without forwarding it', async () => {
    await expect(listen).toBeDisabled();
    await openTab(page, 'Points');
    await page.getByRole('spinbutton', { name: /Gifts/ }).fill('0');
    await page.getByRole('spinbutton', { name: /Follows/ }).fill('0');
    const chatRate = page.getByRole('spinbutton', { name: /Chat messages/ });
    await chatRate.fill('7');
    await chatRate.blur();
    await connectLocalLive(page);
    await expect(feed).toContainText('hello');
    await openTab(page, 'Points');
    await expect(page.getByText('@ana', { exact: true })).toBeVisible();
    await expect(page.locator('.leaderboard-table__points')).toHaveText('7');
    await openTab(page, 'Analytics');
    const metrics = page.locator('[data-guide="analytics-metrics"]');
    await expect(metrics.locator('button').filter({ hasText: 'Chats' })).toContainText('1');
    await openTab(page, 'Stage Alerts');
    await expect(listen).not.toBeChecked();
    expect(posts).toHaveLength(0);
    await expect(overlay.locator('[data-overlay-alert]')).toHaveCount(0);
  });

  await test.step('send the next matching chat to both players', async () => {
    await listen.check();
    // The web_dev fixture sends chat, gift and follow at two-second intervals.
    const chatCycleMs = 3 * 2_000;
    const alert = overlay.locator('[data-stage="chat"] strong');
    await expect(alert).toHaveText('Ana says hello', { timeout: 2 * chatCycleMs });
    const plugin = page.frameLocator('[data-plugin-frame]');
    await expect(plugin.locator('[data-stage="chat"] strong')).toHaveText('Ana says hello');
    await disconnect.click();
    await expect(listen).not.toBeChecked();
    await expect(listen).toBeDisabled();
  });

  await test.step('reconnecting the fixture replays the same IDs without publishing duplicates', async () => {
    await connectLocalLive(page);
    await openTab(page, 'Stage Alerts');
    await listen.check();
    await openTab(page, 'Live feed');
    await expect(feed).toContainText('hello');
    await expect(feed).toContainText('Rose');
    await disconnect.click();
  });
  expect(posts).toEqual([{ kind: 'alert', text: 'Ana says hello', signal: 'chat' }]);
  await isolated.close();
});

test('saving two Stage projects preserves their URLs and routes only to the selected output', async ({ page, browser }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await signInAndInstall(page);
  const stage = page.locator('[data-stage-alerts]');
  const message = stage.getByLabel('Alert message');
  const url = stage.locator('[data-overlay-url] input');
  const first = await url.inputValue();
  const isolated = await browser.newContext();
  const original = await isolated.newPage();
  await original.goto(first);
  await expect(original.locator('body')).toHaveAttribute('data-ready', 'true');

  await test.step('switch projects without losing an unsaved draft', async () => {
    await message.fill('Draft for {name}');
    await newStageProject(page);
    await expect(message).not.toHaveValue('Draft for {name}');
    await expect(url).not.toHaveValue(first);
    await stage.getByRole('radio', { name: 'Follow' }).click();
    await message.fill('Welcome back, {name}');
    await stage.getByRole('button', { name: 'Save overlay' }).click();
    await expect(stage.getByText('Overlay saved.')).toBeVisible();
  });

  const second = await url.inputValue();
  const other = await isolated.newPage();
  await other.goto(second);
  await expect(other.locator('body')).toHaveAttribute('data-ready', 'true');
  // Simulate a desktop edit after the browser source has connected.
  await other.route('**/v1/overlay-access/*', async route => {
    const response = await route.fetch();
    const json = await response.json();
    const layer = json.document.stage.scenes[0].layers[1];
    layer.text = JSON.stringify({ ...JSON.parse(layer.text), accent: 'pink' });
    await route.fulfill({ response, json });
  });
  await selectStageProject(page, /^stage-alerts ·/);
  await expect(message).toHaveValue('Draft for {name}');
  await expect(url).toHaveValue(first);
  await selectStageProject(page, /^stage-alerts-2 ·/);
  await expect(url).toHaveValue(second);

  await test.step('reload without issuing a token or enabling LIVE delivery', async () => {
    const issued: string[] = [];
    page.on('request', request => {
      if (request.method() === 'POST' && request.url().endsWith('/tokens')) issued.push('issued');
    });
    await page.reload();
    await expect(message).toHaveValue('Welcome back, {name}');
    await expect(stage.getByRole('radio', { name: 'Follow' })).toBeChecked();
    await expect(url).toHaveValue(second);
    await expect(stage.getByRole('checkbox')).not.toBeChecked();
    expect(issued).toHaveLength(0);
    expect(await stage.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    await stage.locator('[data-overlay-test] button').click();
    await expect(other.locator('[data-stage="follow"] strong')).toHaveText('Welcome back, Luna');
    await expect(other.locator('[data-stage="follow"]')).toHaveAttribute('data-accent', 'pink');
    await expect(original.locator('[data-overlay-alert]')).toHaveCount(0);
  });

  await openStageSource(page);
  await stage.locator('[data-overlay-revoke] button').click();
  await expect(url).toHaveCount(0);
  await page.reload();
  await openStageSource(page);
  await expect(stage.getByRole('button', { name: 'Revoke token' })).toBeDisabled();
  await expect(url).toHaveCount(0);
  await selectStageProject(page, /^stage-alerts ·/);
  await expect(url).toHaveValue(first);
  await expect(message).not.toHaveValue('Draft for {name}');
  await stage.locator('[data-overlay-test] button').click();
  await expect(original.locator('[data-overlay-alert] strong')).toHaveText('Luna sent Rose!');
  await isolated.close();
});

test('a stale save keeps the draft until the user explicitly reloads the current revision', async ({ page }) => {
  await signInAndInstall(page);
  const stage = page.locator('[data-stage-alerts]');
  await newStageProject(page);
  const selected = stageProject(page);
  await expect(selected).toHaveValue(/^stage-alerts-\d+ ·/);
  const name = await selected.inputValue();
  const second = await page.context().newPage();
  await signInAndInstall(second);
  await selectStageProject(second, name);
  await expect(stageProject(second)).toHaveValue(name);
  const message = stage.getByLabel('Alert message');
  const original = await stage.locator('[data-overlay-url] input').inputValue();
  await message.fill('My draft');
  await second.getByLabel('Alert message').fill('Published {name}');
  await second.getByRole('button', { name: 'Save overlay' }).click();
  await expect(second.getByText('Overlay saved.')).toBeVisible();

  await test.step('concurrent creation preserves both projects and the old base revision', async () => {
    const created = stageProject(second);
    const published = await created.inputValue();
    await newStageProject(second);
    await expect(created).not.toHaveValue(published);
    const competing = await created.inputValue();
    await newStageProject(page);
    await expect(selected).not.toHaveValue(name);
    await selected.click();
    await expect(page.getByRole('option', { name: competing, exact: true })).toHaveAttribute('aria-selected', 'false');
    await selected.fill(name);
    await selected.press('Enter');
    await expect(message).toHaveValue('My draft');
  });

  await stage.getByRole('button', { name: 'Save overlay' }).click();
  await expect(stage.getByRole('alert')).toContainText('newer version');
  await expect(message).toHaveValue('My draft');
  await stage.getByRole('button', { name: 'Discard changes and reload' }).click();
  await expect(message).toHaveValue('Published {name}');
  await expect(stage.locator('[data-overlay-url] input')).toHaveValue(original);
  await expect(stage.getByRole('alert')).toHaveCount(0);
  await second.close();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(stage).toHaveCount(0);
  expect(await page.evaluate(() => sessionStorage.getItem('tiktools-web-stage') === null)).toBe(true);
});
