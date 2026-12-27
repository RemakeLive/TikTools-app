import { expect, test } from '@playwright/test';
import { chatFrame } from './live-frame.ts';

const entry = '/TikTools-app/app/?locale=en';

// The disposable backend allows ten sign-ins per minute. Share one real
// sign-in across these tests, exclusively in the controller tab. Isolated
// browser sources never receive the account session.
let session: string | null = null;
async function signInAndInstall(page: import('@playwright/test').Page) {
  await page.goto(entry);
  if (session) {
    await page.evaluate(token => sessionStorage.setItem('tiktools-web-session', token), session);
    await page.reload();
  } else {
    await page.getByLabel('Email').fill('creator@example.test');
    await page.getByLabel('Password').fill('web-test-password');
    await page.getByRole('button', { name: 'Sign in' }).click();
  }
  await expect(page.getByRole('heading', { name: 'Plugins' })).toBeVisible();
  session = await page.evaluate(() => sessionStorage.getItem('tiktools-web-session'));
  await page.locator('[data-plugin-id="tiktools.stage-alerts"]').getByRole('button', { name: 'Install' }).click();
  await expect(page.locator('[data-stage-alerts]')).toBeVisible();
  await expect(page.locator('[data-overlay-url]')).toBeVisible();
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
  await page.locator('[data-overlay-test]').getByRole('button').click();
  await expect(overlay.locator('[data-overlay-alert] strong')).toHaveText('Luna sent Rose!');

  await expect(preview.locator('[data-overlay-alert] strong')).toHaveText('Luna sent Rose!');
  const rose = '[data-gift="rose"] canvas';
  await expect(overlay.locator(rose)).toBeVisible();
  await expect(preview.locator(rose)).toBeVisible();
  await expect(page.frameLocator('[data-plugin-frame]').locator(rose)).toBeVisible();
  await expect(page.frameLocator('[data-plugin-frame]').locator('#plugin-alert [data-stage]')).toHaveAttribute('data-stage', 'gift');
  await overlay.reload();
  await expect(overlay.locator('body')).toHaveAttribute('data-ready', 'true');
  await expect(overlay.locator('[data-overlay-alert]')).toHaveCount(0);
  await page.locator('[data-overlay-test]').getByRole('button').click();
  await expect(overlay.locator('[data-overlay-alert] strong')).toHaveText('Luna sent Rose!');
  await page.locator('[data-overlay-rotate]').getByRole('button').click();
  await expect(page.locator('[data-overlay-url] input')).not.toHaveValue(overlayUrl);
  const rotated = await page.locator('[data-overlay-url] input').inputValue();
  await overlay.goto(rotated);
  await overlay.reload();
  await expect(overlay.locator('body')).toHaveAttribute('data-ready', 'true');
  await expect(overlay.locator('[data-overlay-alert]')).toHaveCount(0);
  await page.locator('[data-overlay-test]').getByRole('button').click();
  await expect(overlay.locator('[data-overlay-alert] strong')).toHaveText('Luna sent Rose!');
  await isolated.close();
});

test('a revoked or invalid overlay token renders nothing and exposes no data', async ({ page, browser }) => {
  await signInAndInstall(page);
  const overlayUrl = await page.locator('[data-overlay-url] input').inputValue();
  await page.locator('[data-overlay-revoke]').getByRole('button').click();
  await expect(page.getByRole('status', { name: 'TikTools web' })).toHaveText('Overlay token revoked.');

  const isolated = await browser.newContext();
  const overlay = await isolated.newPage();
  await overlay.goto(overlayUrl);
  await expect(page.locator('[data-overlay-test] button')).toBeDisabled();
  await page.locator('[data-overlay-copy] button').click();
  await page.locator('[data-overlay-test] button').click();
  await expect(page.frameLocator('[data-overlay-preview]').locator('[data-overlay-alert]')).toBeVisible();
  await expect(overlay.locator('[data-overlay-alert]')).toHaveCount(0);
  await expect(overlay.locator('body')).not.toContainText('Luna sent Rose!');
  await expect(overlay.locator('body')).not.toContainText('creator@example.test');

  const invalid = await isolated.newPage();
  await invalid.goto('/TikTools-app/app/overlay.html#token=deadbeef&relay=http://127.0.0.1:4180');
  await expect(invalid.locator('[data-overlay-alert]')).toHaveCount(0);
  await expect(invalid.locator('body')).not.toContainText('preferences');
  await isolated.close();
});

test('a configured follow template reaches the preview and an isolated player on mobile', async ({ page, browser }) => {
  await page.setViewportSize({ width: 360, height: 760 });
  await signInAndInstall(page);
  const url = await page.locator('[data-overlay-url] input').inputValue();
  const isolated = await browser.newContext();
  const overlay = await isolated.newPage();
  await overlay.goto(url);
  await expect(overlay.locator('body')).toHaveAttribute('data-ready', 'true');
  await page.getByRole('radio', { name: 'Follow' }).click();
  await page.getByLabel('Alert message').fill('Welcome <b>{name}</b>');
  const plugin = page.frameLocator('[data-plugin-frame]');
  await expect(plugin.locator('[data-stage="follow"] strong')).toHaveText('Welcome <b>Luna</b>');
  await expect(overlay.locator('[data-overlay-alert]')).toHaveCount(0);
  await page.locator('[data-overlay-test] button').click();
  await expect(overlay.locator('[data-stage="follow"] strong')).toHaveText('Welcome <b>Luna</b>');
  await expect(overlay.locator('b')).toHaveCount(0);
  const stage = page.locator('[data-stage-alerts]');
  expect(await stage.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await isolated.close();
});

test('only opted-in fresh LIVE chat reaches Stage through the hosted relay', async ({ page, browser }) => {
  const joined = Promise.withResolvers<import('@playwright/test').WebSocketRoute>();
  await page.route('**/v1/connect', route => route.fulfill({
    json: { status: 'live', roomId: '123', relayToken: 'local-test' },
  }));
  await page.route('**/v1/snapshot', route => route.fulfill({ json: {} }));
  await page.routeWebSocket('**/v1/live?*', socket => socket.onMessage(() => joined.resolve(socket)));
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
  await page.getByLabel('Creator handle').fill('local-room');
  await page.getByRole('button', { name: 'Connect LIVE' }).click();
  const socket = await joined.promise;
  socket.send(chatFrame(100n, 'before'));
  await expect(page.getByText('before', { exact: true })).toBeVisible();
  expect(posts).toHaveLength(0);
  const listen = page.getByRole('checkbox', { name: 'Send new events to the overlay' });
  await listen.check();
  socket.send(chatFrame(101n, 'old', true));
  socket.send(chatFrame(102n, 'hello'));
  socket.send(chatFrame(102n, 'duplicate'));
  await expect(overlay.locator('[data-stage="chat"] strong')).toHaveText('Ana says hello');
  const plugin = page.frameLocator('[data-plugin-frame]');
  await expect(plugin.locator('[data-stage="chat"] strong')).toHaveText('Ana says hello');
  await expect(page.getByText('duplicate', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Disconnect', exact: true }).click();
  await expect(listen).not.toBeChecked();
  await expect(listen).toBeDisabled();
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
    await stage.getByRole('button', { name: 'New overlay' }).click();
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
  await stage.getByRole('button', { name: /^stage-alerts ·/ }).click();
  await expect(message).toHaveValue('Draft for {name}');
  await expect(url).toHaveValue(first);
  await stage.getByRole('button', { name: /^stage-alerts-2 ·/ }).click();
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

  await stage.locator('[data-overlay-revoke] button').click();
  await expect(url).toHaveCount(0);
  await page.reload();
  await expect(stage.getByRole('button', { name: 'Revoke token' })).toBeDisabled();
  await expect(url).toHaveCount(0);
  await stage.getByRole('button', { name: /^stage-alerts ·/ }).click();
  await expect(url).toHaveValue(first);
  await expect(message).not.toHaveValue('Draft for {name}');
  await stage.locator('[data-overlay-test] button').click();
  await expect(original.locator('[data-overlay-alert] strong')).toHaveText('Luna sent Rose!');
  await isolated.close();
});

test('a stale save keeps the draft until the user explicitly reloads the current revision', async ({ page }) => {
  await signInAndInstall(page);
  const stage = page.locator('[data-stage-alerts]');
  await stage.getByRole('button', { name: 'New overlay' }).click();
  const selected = stage.getByRole('button', { pressed: true, name: /^stage-alerts-\d+ ·/ });
  await expect(selected).toBeVisible();
  const name = (await selected.innerText()).trim();
  const second = await page.context().newPage();
  await signInAndInstall(second);
  await second.getByRole('button', { name, exact: true }).click();
  await expect(second.getByRole('button', { name, exact: true })).toHaveAttribute('aria-pressed', 'true');
  const message = stage.getByLabel('Alert message');
  const original = await stage.locator('[data-overlay-url] input').inputValue();
  await message.fill('My draft');
  await second.getByLabel('Alert message').fill('Published {name}');
  await second.getByRole('button', { name: 'Save overlay' }).click();
  await expect(second.getByText('Overlay saved.')).toBeVisible();

  await test.step('concurrent creation preserves both projects and the old base revision', async () => {
    const created = second.getByRole('button', { pressed: true, name: /^stage-alerts-\d+ ·/ });
    const published = await created.innerText();
    await second.getByRole('button', { name: 'New overlay' }).click();
    await expect(created).not.toHaveText(published);
    const competing = (await created.innerText()).trim();
    await stage.getByRole('button', { name: 'New overlay' }).click();
    await expect(stage.getByRole('button', { name: competing, exact: true })).toHaveAttribute('aria-pressed', 'false');
    await expect(selected).not.toHaveText(name);
    await stage.getByRole('button', { name, exact: true }).click();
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
