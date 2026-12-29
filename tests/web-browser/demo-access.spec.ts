import { expect, test } from '@playwright/test';

const demo = '/remakelive-studio/demo/?locale=es&scenario=connection';

test('sign-in expands the same frame and reload restores it until logout', async ({ page, context }) => {
  await page.setViewportSize({ width: 390, height: 740 });
  await page.goto(demo);
  const entry = page.getByRole('button', { name: 'Ir a la app' });
  await expect(entry).toBeInViewport();
  const original = page.url();
  await entry.click();
  const access = page.frameLocator('iframe.demo-app-access');
  const frame = page.locator('iframe.demo-app-access');
  await expect(access.locator('input[type=email]')).toBeVisible();
  await expect(page.locator('input[type=email]')).toHaveCount(0);
  await access.locator('html').evaluate(el => el.setAttribute('data-before-sign-in', 'true'));
  await page.evaluate(() => window.postMessage('tiktools:workspace-ready', location.origin));
  await expect(page.locator('#demo-controls')).toHaveCount(1);
  await access.locator('input[type=email]').fill('creator@example.test');
  await access.locator('input[type=password]').fill('web-test-password');
  await access.locator('button[type=submit]').click();
  await expect(frame).toHaveAttribute('data-workspace', 'true');
  await expect(access.locator('[data-live-empty]')).toBeVisible();
  await expect(access.locator('html')).toHaveAttribute('data-before-sign-in', 'true');
  await expect(page).toHaveURL(original);
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  await expect(page.locator('#demo-controls, [data-demo], .demo-dock, .app-layout')).toHaveCount(0);
  expect(await frame.evaluate(el => {
    const bounds = el.getBoundingClientRect();
    return bounds.width === innerWidth && bounds.height === innerHeight;
  })).toBe(true);
  await expect(page.getByText('Datos ficticios')).toHaveCount(0);
  await expect(page.getByText('demo_creator')).toHaveCount(0);
  expect(context.pages()).toHaveLength(1);
  await page.reload();
  await expect(frame).toHaveAttribute('src', /[?&]resume=1/);
  await expect(access.locator('[data-live-empty]')).toBeVisible();
  await expect(page.locator('#demo-controls, .app-layout')).toHaveCount(0);
  await page.evaluate(() => window.postMessage('tiktools:workspace-logout', location.origin));
  const signOut = Promise.withResolvers<void>();
  await page.route('**/v1/session', async route => {
    if (route.request().method() === 'DELETE') await signOut.promise;
    await route.continue();
  });
  try {
    await access.getByRole('button', { name: 'Cerrar sesión' }).click();
    await expect(access.locator('.web-session-progress')).toBeVisible();
    await expect(access.locator('input[type=email]')).toHaveCount(0);
  } finally {
    signOut.resolve();
  }
  await expect(frame).toHaveCount(0);
  await expect(entry).toBeVisible();
  await expect(page).toHaveURL(original);
  await page.reload();
  await expect(entry).toBeVisible();
  await expect(frame).toHaveCount(0);
  expect(context.pages()).toHaveLength(1);
});

for (const { width, height, scheme } of [
  { width: 360, height: 700, scheme: 'light' },
  { width: 1440, height: 900, scheme: 'dark' },
] as const) {
  test(`web access shows legible controls and the desktop alternative at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto(demo);
    const entry = page.getByRole('button', { name: 'Ir a la app' });
    await entry.click();
    const access = page.frameLocator('iframe.demo-app-access');
    const form = access.locator('.web-login');
    const download = form.getByRole('link', { name: 'Descargar la app de escritorio' });
    await expect(form).toContainText('Accede a tu espacio de Studio.');
    await expect(form).toContainText('sin iniciar sesión');
    await expect(download).toHaveAttribute('href', 'https://github.com/RemakeLive/remakelive-studio/releases');
    await expect(download).toHaveAttribute('target', '_blank');
    await expect(download).toBeInViewport({ ratio: 1 });
    await expect(access.locator('html')).toHaveAttribute('data-theme', scheme);
    await expect(form.locator('input:required')).toHaveCount(2);
    await expect(form.locator('button[type=submit]')).toHaveCSS('background-color', 'rgb(216, 27, 60)');

    const sizes = await form.evaluate(panel => {
      const luminance = (color: string) => {
        const channels = color.match(/[\d.]+/g)?.map(channel => {
          const value = Number(channel) / 255;
          return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
        }) ?? [];
        const [red = 0, green = 0, blue = 0] = channels;
        return red * 0.2126 + green * 0.7152 + blue * 0.0722;
      };
      return Array.from(panel.querySelectorAll('.base-text-field, button[type=submit]'), el => {
        const style = getComputedStyle(el);
        const text = luminance(style.color);
        const fill = luminance(style.backgroundColor);
        return {
          height: el.getBoundingClientRect().height,
          fill: style.backgroundColor,
          contrast: (Math.max(text, fill) + 0.05) / (Math.min(text, fill) + 0.05),
        };
      });
    });
    expect(sizes).toHaveLength(3);
    for (const control of sizes) {
      expect(control.height).toBeGreaterThanOrEqual(44);
      expect(control.fill).not.toBe('rgba(0, 0, 0, 0)');
      expect(control.contrast).toBeGreaterThanOrEqual(4.5);
    }
    await expect.poll(() => form.evaluate(panel =>
      panel.scrollWidth <= panel.clientWidth && Math.round(panel.getBoundingClientRect().height) === window.innerHeight,
    )).toBe(true);
    const password = form.locator('input[autocomplete=current-password]');
    await form.locator('button[aria-pressed]').click();
    await expect(password).toHaveAttribute('type', 'text');
    await password.press('Escape');
    await expect(page.locator('iframe.demo-app-access')).toHaveCount(0);
    await expect(entry).toBeFocused();
  });
}

test('a workspace outage keeps the login in the demo and a retry opens the app', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 700 });
  // Only the retry consumes a sign-in from the shared backend's rate limit.
  await page.route('**/v1/session', route => route.fulfill({
    json: { owner: 'fixture', token: 'fixture', expires_at: 1 },
  }), { times: 1 });
  await page.route('**/v1/catalog', route => route.fulfill({ json: [] }), { times: 1 });
  await page.route('**/v1/documents', route => route.fulfill({ status: 401, json: {} }), { times: 1 });
  await page.goto(demo);
  await page.getByRole('button', { name: 'Ir a la app' }).click();
  const access = page.frameLocator('iframe.demo-app-access');
  await access.locator('input[type=email]').fill('creator@example.test');
  const password = access.locator('input[type=password]');
  await password.fill('web-test-password');
  const submit = access.locator('button[type=submit]');
  await submit.click();
  await expect(access.getByRole('status')).toContainText('El acceso web no está disponible');
  await expect(password).toHaveValue('');
  await expect(access.getByRole('link', { name: 'Descargar la app de escritorio' })).toBeInViewport({ ratio: 1 });
  await password.fill('web-test-password');
  const retry = page.waitForResponse(response =>
    response.request().method() === 'POST' && new URL(response.url()).pathname === '/v1/session');
  await submit.click();
  expect((await retry).status()).toBe(200);
  await expect(page.locator('iframe.demo-app-access')).toHaveAttribute('data-workspace', 'true');
  await expect(access.locator('[data-live-empty]')).toBeVisible();
  await expect(page).toHaveURL(/\/remakelive-studio\/demo\//);
});

test('registration from the welcome starts a real session without copying demo state', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 700 });
  await page.goto('/remakelive-studio/demo/?locale=es');
  await page.getByRole('button', { name: 'Iniciar sesión o crear cuenta' }).click();
  const auth = page.frameLocator('iframe.demo-app-access');
  await auth.getByRole('button', { name: 'Crear cuenta' }).click();
  await auth.locator('input[type=email]').fill('new-visitor@example.test');
  const secret = auth.locator('input[type=password]');
  await expect(secret).toHaveAttribute('autocomplete', 'new-password');
  const submit = auth.locator('button[type=submit]');
  await expect(auth.locator('#password-rule')).toHaveText('Usa entre 8 y 128 caracteres.');
  await secret.fill('demo-7🌹');
  await submit.click();
  await expect(auth.getByRole('status')).toHaveText('Usa entre 8 y 128 caracteres.');
  await expect(secret).toBeFocused();
  await secret.fill('demo-8!🌹');
  const registered = page.waitForResponse(response =>
    response.request().method() === 'POST' && new URL(response.url()).pathname === '/v1/register');
  await submit.click();
  expect((await registered).status()).toBe(200);
  await expect(auth.locator('[data-live-empty]')).toBeVisible();
  await expect(page).toHaveURL(/\/remakelive-studio\/demo\//);
  await expect(page.locator('#demo-controls')).toHaveCount(0);
  const creator = auth.getByRole('textbox', { name: 'Creador', exact: true });
  await expect(creator).toHaveValue('');
  await creator.fill('local-test');
  await auth.getByRole('button', { name: 'Conectar', exact: true }).click();
  await expect(auth.getByRole('log')).toContainText('hello');
  await expect(auth.getByText('demo_creator')).toHaveCount(0);
  expect(await auth.locator('html').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  const revoked = page.waitForResponse(response =>
    response.request().method() === 'DELETE' && response.url().endsWith('/v1/session'));
  await auth.getByRole('button', { name: 'Cerrar sesión' }).click();
  expect((await revoked).status()).toBe(204);
  await expect(page.locator('.demo-app-access')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Ir a la app' })).toBeVisible();
  await expect(page.locator('#live-handle')).toBeVisible();
});

test('the permanent login link and the workspace share one authenticated session', async ({ page }) => {
  await page.goto('/remakelive-studio/app/login.html?locale=es');
  await page.locator('input[type=email]').fill('creator@example.test');
  await page.locator('input[type=password]').fill('web-test-password');
  await page.locator('button[type=submit]').click();
  const home = page.getByRole('link', { name: 'Inicio de RemakeLive Studio' });
  await expect(home).toHaveAttribute('href', /\/remakelive-studio\/landing\/es\/$/);
  await expect(page).toHaveURL(/\/app\/\?locale=es/);
  await page.goto(demo);
  await expect(page.getByRole('button', { name: 'Ir a la app' })).toBeVisible();
  await page.goto('/remakelive-studio/app/login.html?locale=es');
  await expect(home).toBeVisible();
});

test('a revoked saved session reveals the login only after verification', async ({ page }) => {
  await page.goto(demo);
  await page.evaluate(() => {
    sessionStorage.setItem('tiktools-web-session', 'revoked');
    sessionStorage.setItem('tiktools-web-session-expiry', String(Date.now() / 1000 + 600));
  });
  const blocked = Promise.withResolvers<void>();
  await page.route('**/v1/documents', async route => {
    await blocked.promise;
    await route.fulfill({ status: 401, json: {} });
  });
  await page.route('**/v1/catalog', route => route.fulfill({ json: [] }));
  const request = page.waitForRequest('**/v1/documents');
  const entry = page.getByRole('button', { name: 'Ir a la app' });
  await entry.click();
  await request;
  const frame = page.frameLocator('.demo-app-access');
  await expect(frame.locator('input[type=email]')).toHaveCount(0);
  await expect(page.locator('.base-dialog:has(.demo-app-access) .base-dialog__header')).toBeHidden();
  await expect(page.locator('.demo-app-pending progress')).toBeVisible();
  await expect(page.locator('.demo-app-pending button')).toBeInViewport();
  blocked.resolve();
  await expect(frame.locator('input[type=email]')).toBeVisible();
  await frame.locator('input[type=email]').press('Escape');
  await expect(entry).toBeFocused();
});

test('closing access before workspace hydration leaves no saved session', async ({ page }) => {
  await page.route('**/v1/session', route => route.fulfill({
    json: { owner: 'fixture', token: 'fixture', expires_at: Math.floor(Date.now() / 1000) + 300 },
  }));
  await page.route('**/v1/catalog', route => route.fulfill({ json: [] }));
  const blocked = Promise.withResolvers<void>();
  await page.route('**/v1/documents', async route => {
    await blocked.promise;
    await route.abort();
  });
  await page.goto(demo);
  await page.getByRole('button', { name: 'Ir a la app' }).click();
  const frame = page.frameLocator('.demo-app-access');
  await frame.locator('input[type=email]').fill('creator@example.test');
  await frame.locator('input[type=password]').fill('web-test-password');
  const loading = page.waitForRequest('**/v1/documents');
  await frame.locator('button[type=submit]').click();
  await loading;
  await page.locator('.base-dialog:has(.demo-app-access) .base-dialog__header button').click();
  await expect(page.locator('.demo-app-access')).toHaveCount(0);
  blocked.resolve();
  expect(await page.evaluate(() => sessionStorage.getItem('tiktools-web-session') === null)).toBe(true);
});
