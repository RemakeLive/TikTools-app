import { afterEach, expect, it, vi } from 'vitest';
import { verifiedAccount } from '@tests/shared/hosted-account.ts';
import { WebBackendClient } from '@/web-app/api/backend-client.ts';
import { parseHostedPlan } from '@/web-app/api/plan.ts';

const limits = { free: 128, pro: 512 };
const free = { ...verifiedAccount, plan: 'free', source: 'free', expires_at: null, overlay_history_limits: limits };
const origin = 'http://127.0.0.1:4180';

afterEach(() => {
  vi.unstubAllGlobals();
});

it('loads membership for the current session only and treats older deployments as unsupported', async () => {
  const request = vi.fn().mockResolvedValueOnce(new Response('', { status: 404 })).mockResolvedValueOnce(Response.json(free));
  vi.stubGlobal('fetch', request);
  const client = new WebBackendClient(origin);
  const { signal } = new AbortController();
  await expect(client.getPlan(signal)).rejects.toMatchObject({ status: 401 });
  expect(request).not.toHaveBeenCalled();

  client.setSession('unit-test');
  await expect(client.getPlan(signal)).resolves.toBeUndefined();
  await expect(client.getPlan(signal)).resolves.toMatchObject({ plan: 'free', source: 'free', expiresAt: null, limits });
  expect(request).toHaveBeenCalledWith(origin + '/v1/plan', expect.objectContaining({
    method: 'GET', cache: 'no-store', credentials: 'omit', redirect: 'error',
    headers: { authorization: 'Bearer unit-test', 'content-type': 'application/json' },
  }));
});

it('never carries plan information over to another account', async () => {
  const client = new WebBackendClient(origin);
  client.setSession('first');
  const pending = Promise.withResolvers<Response>();
  vi.stubGlobal('fetch', () => pending.promise);
  const plan = client.getPlan(new AbortController().signal);
  client.setSession('second');
  pending.resolve(Response.json(free));
  await expect(plan).rejects.toMatchObject({ status: 0 });
});

it('accepts time-bound Pro grants and rejects contradictory, expired or unsupported plans', () => {
  const now = Math.floor(Date.now() / 1000);
  const expiry = now + 3600;
  const beta = { ...free, plan: 'pro', source: 'beta', expires_at: expiry };
  expect(parseHostedPlan(beta)).toMatchObject({ plan: 'pro', source: 'beta', expiresAt: expiry, limits });
  expect(parseHostedPlan({ ...beta, source: 'supporter' })?.source).toBe('supporter');
  expect(parseHostedPlan({ ...beta, expires_at: now })).toBeUndefined();
  expect(parseHostedPlan({ ...beta, expires_at: null })).toBeUndefined();
  expect(parseHostedPlan({ ...beta, plan: 'max' })).toBeUndefined();
  expect(parseHostedPlan({ ...free, owner: free.email })).toBeUndefined();
  expect(parseHostedPlan({ ...free, beta_available: true })).toBeUndefined();
  expect(parseHostedPlan({ ...free, source: 'supporter' })).toBeUndefined();
  expect(parseHostedPlan({ ...free, overlay_history_limits: { free: 0, pro: 0 } })).toBeUndefined();
});

it('sends verification requests only from a session and preserves leading zeros in the POST body', async () => {
  const request = vi.fn()
    .mockResolvedValueOnce(Response.json({ expires_in: 600, retry_after: 60 }))
    .mockResolvedValueOnce(Response.json({ verified: true }));
  vi.stubGlobal('fetch', request);
  const client = new WebBackendClient(origin);
  const { signal } = new AbortController();
  const code = '01234567';
  await expect(client.requestEmailVerification(signal)).rejects.toMatchObject({ status: 401 });
  await expect(client.confirmEmailVerification(code, signal)).rejects.toMatchObject({ status: 401 });
  client.setSession('unit-test');
  await expect(client.confirmEmailVerification('abcd1234', signal)).rejects.toMatchObject({ status: 400 });
  expect(request).not.toHaveBeenCalled();

  await expect(client.requestEmailVerification(signal)).resolves.toEqual({ expiresIn: 600, retryAfter: 60 });
  await client.confirmEmailVerification(code, signal);
  expect(request).toHaveBeenCalledWith(origin + '/v1/email/verification/request', expect.objectContaining({
    method: 'POST', body: '{}', cache: 'no-store',
  }));
  expect(request).toHaveBeenCalledWith(origin + '/v1/email/verification/confirm', expect.objectContaining({
    method: 'POST', body: JSON.stringify({ code }), cache: 'no-store',
  }));
});

it('reads explicit account methods without guessing on older or malformed responses', () => {
  const linked = parseHostedPlan({ ...free, has_password: false, google_linked: true });
  expect(linked).toMatchObject({ hasPassword: false, googleLinked: true });
  const password = parseHostedPlan({ ...free, has_password: true, google_linked: false });
  expect(password).toMatchObject({ hasPassword: true, googleLinked: false });
  const legacy = parseHostedPlan(free);
  expect(legacy?.hasPassword).toBeUndefined();
  expect(legacy?.googleLinked).toBeUndefined();
  expect(parseHostedPlan({ ...free, has_password: 1, google_linked: 'false' })).toEqual(legacy);
});
