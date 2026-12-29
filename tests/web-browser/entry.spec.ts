import { expect, test, type Page } from '@playwright/test';
import { hostedAccount, verifiedAccount } from '../shared/hosted-account.ts';
import { entry, openController, openTab, signIn } from './workspace.ts';

for (const document of ['plugin.html', 'overlay.html']) {
  test(`opening ${document} uses an embedded icon without allowing network images`, async ({ page }) => {
    await page.goto(entry.split('?')[0] + document);
    const policy = page.locator('meta[http-equiv="Content-Security-Policy"]');
    await expect(policy).toHaveAttribute('content', /img-src data:;/);
    await expect(policy).toHaveAttribute('content', /script-src 'self';/);
    await expect(page.locator('link[rel="icon"]')).toHaveAttribute('href', /^data:image\/svg\+xml;base64,.+/);
  });
}

test('the login and registration forms run under the same-origin script policy', async ({ page }) => {
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', event => {
      document.documentElement.dataset.blockedDirective = event.effectiveDirective;
    });
  });
  await page.goto(entry);
  const policy = page.locator('meta[http-equiv="Content-Security-Policy"]');
  await expect(policy).toHaveAttribute('content', /(?:^|;)\s*script-src\s+'self'\s*(?:;|$)/);
  await expect(page.locator('script:not([src])')).toHaveCount(0);
  await page.getByRole('button', { name: 'Create account', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Create account', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Sign in', exact: true })).toBeVisible();
  await expect(page.locator('html')).not.toHaveAttribute('data-blocked-directive', /.+/);
});

test('the main web app has no fictional demo host or preloaded events', async ({ page }) => {
  await page.goto(entry);
  await expect(page.getByRole('heading', { name: 'RemakeLive Studio web' })).toBeVisible();
  await expect(page.getByText('Fictional data')).toHaveCount(0);
  await expect(page.getByText('@demo_creator')).toHaveCount(0);
  await expect(page.getByText('Interactive demo')).toHaveCount(0);
  await expect(page.getByText('Luna')).toHaveCount(0);
  await expect(page.getByText('Sofía')).toHaveCount(0);
  await expect(page.getByText('Milo')).toHaveCount(0);
});

test('signed-in preferences persist and LIVE shows an honest empty state', async ({ page }) => {
  await openController(page);
  await expect(page.locator('[data-live-empty]')).toHaveText('No LIVE channel is connected.');
  await openTab(page, 'Settings');
  await expect(page.getByRole('button', { name: 'Save preferences' })).toBeVisible();
  await page.getByRole('radio', { name: 'Dark' }).click();
  await page.getByRole('button', { name: 'Save preferences' }).click();
  await expect(page.getByRole('status', { name: 'RemakeLive Studio web' })).toHaveText('Preferences saved to RemakeBackend.');
  await page.reload();
  await expect(page.getByRole('textbox', { name: 'Creator', exact: true })).toBeVisible();
  await openTab(page, 'Settings');
  await expect(page.getByRole('radio', { name: 'Dark' })).toBeChecked();
  await page.getByRole('tab', { name: 'Account & Cloud' }).click();
  await page.getByRole('radio', { name: 'My documents' }).click();
  await expect(page.getByText('preferences · r')).toBeVisible();
});

test('a failed login keeps the desktop download accessible without exposing the workspace', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 560 });
  await page.route('**/v1/session', route => route.fulfill({ status: 401, json: {} }));
  await page.goto(entry);
  await page.getByLabel('Email').fill('visitor@example.test');
  await page.getByLabel('Password').fill('wrong-password');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('status', { name: 'RemakeLive Studio web' })).toContainText('Sign-in failed');
  await expect(page.getByLabel('Email')).toHaveValue('visitor@example.test');
  await expect(page.getByRole('textbox', { name: 'Creator', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Save preferences' })).toHaveCount(0);
  const download = page.getByRole('link', { name: 'Download the desktop app' });
  await expect(download).toHaveAttribute('href', 'https://github.com/RemakeLive/remakelive-studio/releases');
  await download.scrollIntoViewIfNeeded();
  await expect(download).toBeInViewport();
  expect(await page.locator('#app').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
});

for (const { failure, message } of [
  { failure: 'offline', message: 'Web sign-in is unavailable' },
  { failure: 503, message: 'Web sign-in is unavailable' },
  { failure: 429, message: 'Too many sign-in attempts' },
] as const) {
  test(`web sign-in explains ${failure} and keeps account-free desktop access available`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 700 });
    await page.route('**/v1/session', route => failure === 'offline'
      ? route.abort()
      : route.fulfill({ status: failure, json: {} }));
    await page.goto(entry);
    await page.getByLabel('Email').fill('visitor@example.test');
    await page.getByLabel('Password').fill('wrong-password');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByRole('status', { name: 'RemakeLive Studio web' })).toContainText(message);
    const download = page.getByRole('link', { name: 'Download the desktop app', exact: true });
    await expect(download).toHaveAccessibleDescription('Use the app without signing in.');
    await expect(download).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole('textbox', { name: 'Creator', exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Save preferences' })).toHaveCount(0);
    expect(await page.locator('#app').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  });
}

for (const { failure, message } of [
  { failure: 404, message: 'Registration is disabled' },
  { failure: 503, message: 'Registration could not be confirmed' },
] as const) {
  test(`registration explains ${failure} without opening a workspace`, async ({ page }) => {
    await page.route('**/v1/register', route => route.fulfill({ status: failure, json: {} }));
    await page.goto(entry);
    await page.getByRole('button', { name: 'Create account' }).click();
    await page.getByLabel('Email').fill('visitor@example.test');
    await page.locator('#login-password').fill('web-test-password');
    await page.locator('button[type=submit]').click();
    await expect(page.getByRole('status', { name: 'RemakeLive Studio web' })).toContainText(message);
    await expect(page.locator('[data-live-empty]')).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Download the desktop app' })).toBeVisible();
    if (failure === 503) {
      await expect(page.locator('button[type=submit]')).toHaveText('Sign in');
      await expect(page.locator('#login-password')).toHaveValue('');
    }
  });
}

test('the shared workspace clears tab searches when another account opens in the same page', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.name));
  await signIn(page);
  await expect(page.locator('.app-menu-bar')).toBeVisible();
  await expect(page.locator('.app-status-bar')).toBeVisible();
  await expect(page.locator('#live-handle')).toBeVisible();
  await expect(page.locator('#live-cookie, #demo-controls')).toHaveCount(0);
  await openTab(page, 'Points');
  const search = page.locator('.points-leaderboard input[type="search"]');
  await search.fill('first-viewer');
  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.getByRole('button', { name: 'Create account' }).click();
  await page.getByLabel('Email').fill('second-owner@example.test');
  await page.locator('#login-password').fill('new-owner-pass');
  await page.locator('button[type=submit]').click();
  await expect(page.locator('#live-handle')).toHaveValue('');
  await openTab(page, 'Points');
  await expect(search).toHaveValue('');
  expect(errors).toEqual([]);
});

async function googleFixture(page: Page) {
  // Only the Google exchange is simulated. Documents and the automatic LIVE
  // directory lookup must use a session accepted by the disposable backend.
  const controller = await page.context().newPage();
  await openController(controller);
  const session = await controller.evaluate(() => {
    const token = sessionStorage.getItem('tiktools-web-session');
    const expiry = sessionStorage.getItem('tiktools-web-session-expiry');
    if (!token || !expiry) throw new Error('Missing test session');
    return { token, expires_at: Number(expiry) };
  });
  await controller.close();
  return { session, ...await googleButton(page) };
}

async function googleButton(page: Page) {
  const nonce = 'a'.repeat(64);
  const credential = 'fixture-google-credential';
  await page.route('**/v1/auth/providers', route => route.fulfill({ json: { google: true } }));
  await page.route('**/v1/google/challenge', route => route.fulfill({
    json: { nonce, client_id: 'fixture.apps.googleusercontent.com' },
  }));
  await page.route('https://accounts.google.com/gsi/client', route => route.fulfill({
    contentType: 'application/javascript',
    body: `window.google = { accounts: { id: {
      initialize(options) { this.options = options; },
      renderButton(container, options) {
        container.dataset.shape = options.shape;
        container.dataset.nonce = this.options.nonce;
        const button = document.createElement('button');
        button.style.width = options.width + 'px';
        button.style.height = '40px';
        button.textContent = 'Continue with Google';
        button.onclick = () => this.options.callback({ credential: '${credential}' });
        container.append(button);
      }
    } } };`,
  }));

  return { credential, nonce };
}

test('Google loads while the challenge is pending and refreshes a visible sign-in only once', async ({ page }) => {
  await page.clock.install();
  const { nonce } = await googleButton(page);
  const nextNonce = 'b'.repeat(64);
  const pending = Promise.withResolvers<void>();
  let challenges = 0;
  await page.route('**/v1/google/challenge', async route => {
    challenges++;
    const first = challenges === 1;
    if (first) await pending.promise;
    await route.fulfill({ json: { nonce: first ? nonce : nextNonce, client_id: 'fixture.apps.googleusercontent.com' } });
  });

  const frame = page.locator('iframe[title="Google"]');
  const container = page.frameLocator('iframe[title="Google"]').locator('#button');
  const sdk = page.waitForResponse('https://accounts.google.com/gsi/client');
  await page.goto(entry, { waitUntil: 'domcontentloaded' });
  await sdk;
  await expect.poll(() => challenges).toBe(1);
  await expect(container).toBeEmpty();
  pending.resolve();
  await expect(frame).toHaveClass(/web-google__ready/);
  await expect(frame).toHaveCSS('border-radius', '20px');
  await expect(frame).toHaveCSS('height', '40px');
  await expect(container).toHaveAttribute('data-nonce', nonce);

  const expiryMs = 270_000;
  await page.clock.fastForward(expiryMs);
  await expect(container).toHaveAttribute('data-nonce', nextNonce);
  await expect(frame).toHaveClass(/web-google__ready/);
  await page.clock.fastForward(expiryMs);
  await expect(page.getByRole('button', { name: 'Try Google again' })).toBeVisible();
  expect(challenges).toBe(2);
});

test('Google sign-in is isolated and an existing password account is never linked implicitly', async ({ page }) => {
  const { session, credential, nonce } = await googleFixture(page);
  const submitted: unknown[] = [];
  await page.route('**/v1/google/session', route => {
    submitted.push(route.request().postDataJSON());
    if (submitted.length === 1) return route.fulfill({ status: 409, json: {} });
    return route.fulfill({ json: { ...hostedAccount, ...session } });
  });

  await page.goto(entry);
  const button = page.frameLocator('iframe[title="Google"]').getByRole('button');
  await expect(button).toBeVisible();
  await expect(page.frameLocator('iframe[title="Google"]').locator('[data-shape=pill]')).toBeVisible();
  await page.evaluate(() => window.postMessage({ type: 'studio:google-id', credential: 'wrong-source' }, location.origin));
  await button.click();
  await expect(page.getByText(/Use the original sign-in method/)).toBeVisible();
  expect(submitted).toEqual([{ credential, nonce }]);
  await expect(page.getByLabel('Password')).toBeEnabled();
  await page.getByRole('button', { name: 'Try Google again' }).click();
  await button.click();
  await expect(page.getByRole('textbox', { name: 'Creator', exact: true })).toBeVisible();
  await expect(page.locator('iframe[title="Google"]')).toHaveCount(0);
  const stored = await page.evaluate(token => sessionStorage.getItem('tiktools-web-session') === token, session.token);
  expect(stored).toBe(true);
  await page.reload();
  await expect(page.locator('#live-handle')).toBeVisible();
});

test('a matching Google address requires an explicit password confirmation before opening Studio', async ({ page }) => {
  const { session } = await googleFixture(page);
  const tickets = ['a', 'b', 'c'].map(letter => letter.repeat(64));
  const confirmations: unknown[] = [];
  let offers = 0;
  await page.route('**/v1/google/session', route => route.fulfill({
    status: 409, json: { email: hostedAccount.email, link_token: tickets[offers++] },
  }));
  await page.route('**/v1/google/link', route => {
    confirmations.push(route.request().postDataJSON());
    if (confirmations.length === 1) return route.fulfill({ status: 401, json: {} });
    return route.fulfill({ json: { ...hostedAccount, ...session } });
  });

  await page.setViewportSize({ width: 360, height: 700 });
  await page.goto(entry);
  const google = page.frameLocator('iframe[title="Google"]').getByRole('button');
  const password = page.getByLabel('Studio password', { exact: true });
  const link = page.getByRole('button', { name: 'Link Google' });

  await test.step('Google is first and cancel discards the offer', async () => {
    await expect(google).toBeVisible();
    const frame = page.locator('iframe[title="Google"]');
    expect(await frame.evaluate(el => {
      const email = document.getElementById('login-email');
      return email && el.getBoundingClientRect().bottom < email.getBoundingClientRect().top
        && document.documentElement.scrollWidth <= innerWidth && el.clientWidth <= 400;
    })).toBe(true);
    await google.click();
    await expect(password).toBeFocused();
    await expect(page.getByLabel('Email')).toHaveValue(hostedAccount.email);
    await expect(page.getByLabel('Email')).not.toBeEditable();
    await expect(link).toBeDisabled();
    await expect(frame).toHaveCount(0);
    await expect(page.locator('#live-handle')).toHaveCount(0);
    await page.getByRole('button', { name: 'Cancel' }).click();
    await expect(page.getByLabel('Email')).toBeFocused();
    expect(confirmations).toEqual([]);
  });

  await test.step('wrong password discards the ticket and never signs in', async () => {
    await google.click();
    await password.fill('incorrect');
    await link.click();
    await expect(page.getByText(/Choose Google again/)).toBeVisible();
    await expect(page.locator('#login-password')).toHaveValue('');
    await expect(page.locator('#live-handle')).toHaveCount(0);
    expect(confirmations).toEqual([{ password: 'incorrect', link_token: tickets[1] }]);
  });

  await test.step('a fresh proof opens the original workspace and stores only the session', async () => {
    await google.click();
    await password.fill('fixture-password');
    await password.press('Enter');
    await expect(page.locator('#live-handle')).toBeVisible();
    expect(confirmations).toHaveLength(2);
    expect(confirmations[1]).toEqual({ password: 'fixture-password', link_token: tickets[2] });
    expect(await page.evaluate(values => {
      const saved = JSON.stringify([localStorage, sessionStorage, location.href]);
      return values.some(value => saved.includes(value));
    }, [...tickets, 'fixture-password'])).toBe(false);
  });
});

test('a transient provider failure allows one manual retry and disabled Google never loads', async ({ page }) => {
  let discoveries = 0;
  const unexpected: string[] = [];
  await page.route('**/v1/auth/providers', route => {
    discoveries += 1;
    return discoveries === 1
      ? route.fulfill({ status: 503, json: {} })
      : route.fulfill({ json: { google: false } });
  });
  await page.route('**/v1/google/**', route => {
    unexpected.push('challenge');
    return route.abort();
  });
  await page.route('https://accounts.google.com/**', route => {
    unexpected.push('provider');
    return route.abort();
  });

  await page.goto(entry);
  const retry = page.getByRole('button', { name: 'Try Google again' });
  await expect(retry).toBeVisible();
  expect(discoveries).toBe(1);
  const disabled = page.waitForResponse(response => response.url().endsWith('/v1/auth/providers') && response.status() === 200);
  await retry.click();
  await disabled;
  await page.getByLabel('Email').fill('visitor@example.test');
  await expect(page.getByLabel('Password')).toBeEnabled();
  await expect(retry).toHaveCount(0);
  await expect(page.locator('iframe[title="Google"]')).toHaveCount(0);
  expect(discoveries).toBe(2);
  expect(unexpected).toEqual([]);
});

test('an SDK that renders nothing offers a retry and leaves password login usable', async ({ page }) => {
  await page.route('**/v1/auth/providers', route => route.fulfill({ json: { google: true } }));
  await page.route('**/v1/google/challenge', route => route.fulfill({
    json: { nonce: 'b'.repeat(64), client_id: 'fixture.apps.googleusercontent.com' },
  }));
  await page.route('https://accounts.google.com/gsi/client', route => route.fulfill({
    contentType: 'application/javascript',
    body: 'window.google = { accounts: { id: { initialize() {}, renderButton() {} } } };',
  }));
  await page.route('**/v1/session', route => route.fulfill({ status: 401, json: {} }));

  const sdk = page.waitForResponse('https://accounts.google.com/gsi/client');
  await page.goto(entry);
  await sdk;
  await expect(page.getByRole('button', { name: 'Try Google again' })).toBeVisible();
  await expect(page.locator('iframe[title="Google"]')).toHaveCount(0);
  await page.getByLabel('Email').fill('visitor@example.test');
  await page.getByLabel('Password').fill('wrong-password');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('status', { name: 'RemakeLive Studio web' })).toContainText('Sign-in failed');
});

async function mockAccountPlan(page: Page, method: 'password' | 'google') {
  await page.route('**/v1/plan', route => route.fulfill({
    json: {
      ...verifiedAccount, has_password: method === 'password', google_linked: method === 'google', plan: 'free', source: 'free',
      expires_at: null, overlay_history_limits: { free: 128, pro: 512 },
    },
  }));
}

async function expectPasswordUpdated(page: Page) {
  await expect(page.getByRole('heading', { name: 'Sign in', exact: true })).toBeVisible();
  await expect(page.getByText('Password updated. Sign in again.', { exact: true })).toBeVisible();
  await expect(page.locator('#login-password')).toHaveValue('');
  await expect(page.getByRole('button', { name: 'Save preferences' })).toHaveCount(0);
  expect(await page.evaluate(() => Object.keys(sessionStorage).filter(key => key.startsWith('tiktools-web-session')))).toEqual([]);
}

test('password recovery requires the emailed code and matching passwords before returning to sign-in', async ({ page }) => {
  const email = verifiedAccount.email;
  const code = 'abc123de'.repeat(4);
  const next = 'reset-password-fixture';
  const submissions: unknown[] = [];
  await page.route('**/v1/auth/providers', route => route.fulfill({ json: { google: false, password_reset: true } }));
  await page.route('**/v1/password/reset/*', route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    submissions.push([request.method(), path, request.postDataJSON()]);
    return route.fulfill({ status: path.endsWith('/request') ? 202 : 204 });
  });
  await page.setViewportSize({ width: 360, height: 700 });
  await page.goto(entry);
  await test.step('request a code for the account email', async () => {
    await page.getByRole('button', { name: 'Forgot password?' }).click();
    await page.locator('#password-email').fill(email);
    await page.getByRole('button', { name: 'Send code' }).click();
    await expect(page.locator('#password-code')).toBeVisible();
    expect(submissions).toEqual([['POST', '/v1/password/reset/request', { email }]]);
  });
  await test.step('submit the new password only once both entries match', async () => {
    const reset = page.getByRole('button', { name: 'Reset password', exact: true });
    await page.locator('#password-code').fill(code);
    await page.locator('#password-next').fill(next);
    await page.locator('#password-confirm').fill('different-fixture');
    await reset.click();
    await expect(page.getByText('Passwords do not match.')).toBeVisible();
    expect(submissions).toHaveLength(1);
    await page.locator('#password-confirm').fill(next);
    await reset.click();
    await expectPasswordUpdated(page);
    expect(submissions).toEqual([
      ['POST', '/v1/password/reset/request', { email }],
      ['POST', '/v1/password/reset/confirm', { email, code, new_password: next }],
    ]);
  });
});

test('a server without email recovery leaves sign-in accessible without requesting a code', async ({ page }) => {
  await page.route('**/v1/auth/providers', route => route.fulfill({ json: { google: false } }));
  const submissions: string[] = [];
  await page.route('**/v1/password/reset/*', route => {
    submissions.push(route.request().method());
    return route.abort();
  });
  await page.goto(entry);
  await page.getByRole('button', { name: 'Forgot password?' }).click();
  await expect(page.getByText('Password recovery by email is unavailable')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Send code' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Back' }).click();
  await expect(page.locator('#login-password')).toBeEnabled();
  expect(submissions).toEqual([]);
});

test('changing a password submits the current password and clears the controller session', async ({ page }) => {
  await openController(page);
  await mockAccountPlan(page, 'password');
  const current = 'current-password-fixture';
  const next = 'changed-password-fixture';
  const submissions: unknown[] = [];
  await page.route('**/v1/account/password', route => {
    const request = route.request();
    submissions.push([request.method(), Boolean(request.headers().authorization), request.postDataJSON()]);
    return route.fulfill({ status: 204 });
  });
  await openTab(page, 'Settings');
  await page.getByRole('tab', { name: 'Account & Cloud' }).click();
  await page.getByRole('button', { name: 'Change password' }).click();
  const dialog = page.getByRole('dialog', { name: 'Change password' });
  await dialog.locator('#password-current').fill(current);
  await dialog.locator('#password-next').fill(next);
  await dialog.locator('#password-confirm').fill(next);
  await dialog.getByRole('button', { name: 'Change password' }).click();
  await expectPasswordUpdated(page);
  expect(submissions).toEqual([['POST', true, { current_password: current, new_password: next }]]);
});

test('selecting Google for deletion uses a dedicated challenge and requires a final click', async ({ page }) => {
  await page.clock.install();
  await openController(page);
  const { credential, nonce } = await googleFixture(page);
  await mockAccountPlan(page, 'google');
  const deletionNonce = 'b'.repeat(nonce.length);
  const retryNonce = 'c'.repeat(nonce.length);
  const submissions: unknown[] = [];
  await page.route('**/v1/account/delete/challenge', route => route.fulfill({
    json: { nonce: submissions.length ? retryNonce : deletionNonce, client_id: 'fixture.apps.googleusercontent.com' },
  }));
  await page.route('**/v1/account/delete', route => {
    submissions.push(route.request().postDataJSON());
    return route.fulfill({ status: submissions.length === 1 ? 429 : 204 });
  });
  await openTab(page, 'Settings');
  await page.getByRole('tab', { name: 'Account & Cloud' }).click();
  await page.getByRole('button', { name: 'Delete account' }).click();
  const dialog = page.getByRole('dialog', { name: 'Delete account' });
  await dialog.getByRole('checkbox').click();
  await expect(dialog.locator('.web-google__ready')).toBeVisible();
  const deletionExpiryMs = 105_000;
  await page.clock.fastForward(deletionExpiryMs);
  await dialog.getByRole('button', { name: 'Try Google again' }).click();
  const google = dialog.frameLocator('iframe[title="Google"]').getByRole('button');
  await google.click();
  await expect(dialog).toContainText('Google account selected');
  expect(submissions).toEqual([]);
  const remove = dialog.getByRole('button', { name: 'Delete account' });
  await remove.click();
  await expect(dialog.getByRole('alert')).toContainText('Too many attempts');
  await expect(remove).toBeDisabled();
  await dialog.getByRole('button', { name: 'Try Google again' }).click();
  await google.click();
  await remove.click();
  await expect(page.getByLabel('Email', { exact: true })).toBeVisible();
  expect(submissions).toEqual([
    { credential, nonce: deletionNonce, confirm: 'DELETE' },
    { credential, nonce: retryNonce, confirm: 'DELETE' },
  ]);
});

const desktopPage = entry.replace('/?', '/login.html?') + '#desktop-google=';
const desktopProof = 'd'.repeat(64);

test('desktop linking returns a code and preserves the browser session', async ({ page }) => {
  const { nonce, credential } = await googleButton(page);
  const ticket = 'e'.repeat(64);
  const code = 'f'.repeat(32);
  const requests: unknown[] = [];
  await page.addInitScript(() => sessionStorage.setItem('tiktools-web-session', 'existing'));
  await page.route('**/v1/google/session', route => {
    requests.push(route.request().postDataJSON(), route.request().headers().authorization);
    return route.fulfill({ status: 409, json: { email: hostedAccount.email, link_token: ticket } });
  });
  await page.route('**/v1/google/link', route => {
    requests.push(route.request().postDataJSON());
    return route.fulfill({ json: { email: hostedAccount.email, code } });
  });
  await page.goto(desktopPage + desktopProof);
  await page.frameLocator('iframe[title="Google"]').getByRole('button').click();
  await page.getByLabel('Studio password').fill('password-fixture');
  await page.getByRole('button', { name: 'Link Google' }).click();
  await expect(page.locator('code')).toHaveText(code);
  expect(requests).toEqual([
    { credential, nonce, desktop_challenge: desktopProof }, undefined,
    { link_token: ticket, password: 'password-fixture' },
  ]);
  expect(await page.evaluate(() => sessionStorage.getItem('tiktools-web-session'))).toBe('existing');
  expect(new URL(page.url()).hash).toBe('#desktop-google');
  await page.reload();
  await expect(page.getByRole('status')).toContainText('Start sign-in again');
  await expect(page.locator('code, iframe, input')).toHaveCount(0);
});

test('desktop login rejects a browser session response', async ({ page }) => {
  await googleButton(page);
  await page.route('**/v1/google/session', route => route.fulfill({
    json: { ...hostedAccount, token: 'browser-only', expires_at: 2000000000 },
  }));
  await page.goto(desktopPage + desktopProof);
  await page.frameLocator('iframe[title="Google"]').getByRole('button').click();
  await expect(page.getByRole('alert')).toContainText('unavailable');
  expect(await page.evaluate(() => sessionStorage.getItem('tiktools-web-session'))).toBeNull();
  await expect(page.locator('code')).toHaveCount(0);
});
