import { enableAutoUnmount, flushPromises } from '@vue/test-utils';
import { afterEach, expect, it, vi } from 'vitest';
import { hostedAccount } from '@tests/shared/hosted-account.ts';
import { accessCopy } from '@/features/cloud-account/model/access-copy.ts';
import { translator } from '@/shared/i18n/test-message.ts';
import { mountWithPlugins } from '@/shared/lib/testing/mount.ts';
import HostedPlanPanel from '@/features/cloud-account/ui/HostedPlanPanel.vue';
import type { HostedPlan } from '@/web-app/api/plan.ts';
import { paypalPaymentLink } from '@/web-app/payment-link.ts';

enableAutoUnmount(afterEach);
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const t = translator();
const limits = { free: 24, pro: 96 };
const free: HostedPlan = {
  ...hostedAccount,
  verified: true, verificationEnabled: true, betaAvailable: false,
  plan: 'free', source: 'free', expiresAt: null, limits,
};
function render(load: () => Promise<HostedPlan | undefined>) {
  const requestVerification = vi.fn().mockResolvedValue({ expiresIn: 600, retryAfter: 60 });
  const confirmVerification = vi.fn().mockResolvedValue(undefined);
  const api = { load, requestVerification, confirmVerification };
  const wrapper = mountWithPlugins(HostedPlanPanel, { props: { api } });
  return { wrapper, requestVerification, confirmVerification };
}

it('uses the server limits, labels only the active plan and refreshes at the end of a beta grant', async () => {
  const now = new Date('2026-12-01T12:00:00Z');
  const durationMs = 2000;
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
  vi.setSystemTime(now);
  const expiresAt = (now.getTime() + durationMs) / 1000;
  const beta: HostedPlan = { ...free, plan: 'pro', source: 'beta', expiresAt, limits };
  const load = vi.fn().mockResolvedValueOnce(beta).mockResolvedValueOnce(free);
  const { wrapper } = render(load);
  await flushPromises();
  expect(wrapper.findAll('dt').map(row => row.text())).toEqual(['Free', expect.stringContaining(t('account.plan.current')), 'Max']);
  expect(wrapper.get('dl > div:nth-child(2) strong').text()).toBe('Pro');
  expect(wrapper.findAll('dd').map(row => row.text())).toEqual([
    t('account.plan.events', { limit: limits.free }),
    t('account.plan.events', { limit: limits.pro }),
    t('account.plan.soon'),
  ]);
  const expires = new Date(expiresAt * 1000).toLocaleString('en', { dateStyle: 'medium', timeStyle: 'short' });
  const profilePlan = wrapper.get('.hosted-profile__plan');
  expect(profilePlan.get('strong').text()).toBe('Pro');
  expect(profilePlan.text()).toContain(t('account.plan.beta', { expires }));
  expect(wrapper.get('.hosted-plan__included').text()).toBe(t('account.plan.included'));

  await vi.advanceTimersByTimeAsync(durationMs);
  expect(load).toHaveBeenCalledTimes(2);
  expect(wrapper.get('dt').text()).toContain(t('account.plan.current'));
  expect(wrapper.get('.hosted-profile__plan strong').text()).toBe('Free');
  expect(wrapper.text()).not.toContain(expires);
});

it('shows a recoverable error without guessing a plan and hides the panel on an older backend', async () => {
  const load = vi.fn().mockRejectedValueOnce(new Error()).mockResolvedValueOnce(undefined);
  const { wrapper } = render(load);
  await flushPromises();
  expect(wrapper.get('.hosted-plan__compare [role="status"]').text()).toContain(t('account.plan.unavailable'));
  expect(wrapper.find('dl').exists()).toBe(false);
  await wrapper.get('button').trigger('click');
  await flushPromises();
  expect(load).toHaveBeenCalledTimes(2);
  expect(wrapper.find('.hosted-plan').exists()).toBe(false);
});

it('requests a code on demand and refreshes the server plan after confirmation', async () => {
  const load = vi.fn()
    .mockResolvedValueOnce({ ...free, verified: false, betaAvailable: true })
    .mockResolvedValueOnce(free);
  const { wrapper, requestVerification, confirmVerification } = render(load);
  await flushPromises();
  expect(wrapper.get('.account-summary').text()).toContain(t('account.verify.unverified'));
  expect(wrapper.text()).toContain(t('account.verify.beta'));
  expect(requestVerification).not.toHaveBeenCalled();
  await wrapper.get('form button').trigger('click');
  await flushPromises();
  expect(requestVerification).toHaveBeenCalledTimes(1);
  expect(wrapper.text()).toContain(free.email);
  const confirm = wrapper.get('button[type="submit"]');
  expect(confirm.attributes('disabled')).toBeDefined();
  const input = wrapper.get('input');
  const code = '01234567';
  await input.setValue(code);
  confirmVerification.mockRejectedValueOnce(Object.assign(new Error(), { status: 400 }));
  await wrapper.get('form').trigger('submit');
  await flushPromises();
  expect(wrapper.text()).toContain(t('account.verify.invalid'));
  expect(load).toHaveBeenCalledTimes(1);

  await wrapper.get('form').trigger('submit');
  await flushPromises();
  expect(confirmVerification).toHaveBeenCalledWith(code, expect.anything());
  expect(load).toHaveBeenCalledTimes(2);
  expect(wrapper.find('input').exists()).toBe(false);
  expect(wrapper.get('.account-summary').text()).toContain(t('account.verify.verified'));
  expect(wrapper.text()).not.toContain(t('account.plan.beta', { expires: '' }));
});

it('keeps disabled verification hidden and copies only the opaque account ID', async () => {
  const writeText = vi.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error());
  vi.stubGlobal('navigator', { clipboard: { writeText } });
  const { wrapper } = render(async () => ({ ...free, verified: false, verificationEnabled: false }));
  await flushPromises();
  expect(wrapper.find('form').exists()).toBe(false);
  expect(wrapper.find('.hosted-profile__methods').exists()).toBe(false);
  expect(wrapper.text()).not.toContain(free.owner);
  const copy = wrapper.get('.hosted-plan__support button');
  await copy.trigger('click');
  await flushPromises();
  expect(writeText).toHaveBeenCalledWith(free.owner);
  expect(wrapper.text()).toContain(t('common.copied'));
  await copy.trigger('click');
  await flushPromises();
  expect(wrapper.get('code').text()).toBe(free.owner);
});

const checkout = 'https://www.paypal.com/ncp/payment/TESTONLY12345';

it('only accepts canonical PayPal product links without extra identifiers or parameters', () => {
  const prefixed = 'https://www.paypal.com/ncp/payment/PLB-TESTONLY1234';
  expect(paypalPaymentLink(prefixed)).toBe(prefixed);
  expect(paypalPaymentLink(checkout)).toBe(checkout);
  expect(paypalPaymentLink(checkout.replace('https:', 'http:'))).toBeUndefined();
  expect(paypalPaymentLink(checkout.replace('.com/', '.com.example.invalid/'))).toBeUndefined();
  expect(paypalPaymentLink(checkout.replace('.com/', '.com@example.invalid/'))).toBeUndefined();
  expect(paypalPaymentLink(checkout.replace('www.', 'user@www.'))).toBeUndefined();
  expect(paypalPaymentLink(checkout.replace('/ncp/payment/', '/donate/'))).toBeUndefined();
  expect(paypalPaymentLink(checkout + '?custom=id')).toBeUndefined();
  expect(paypalPaymentLink(checkout + '#fragment')).toBeUndefined();
  expect(paypalPaymentLink(checkout + '/next')).toBeUndefined();
  expect(paypalPaymentLink('javascript:void(0)')).toBeUndefined();
});

it.each([undefined, '', checkout + '?tracking=1'])('omits billing when the link is missing or unsafe (%s)', async value => {
  vi.stubEnv('VITE_STUDIO_PAYPAL_LINK', value);
  const { wrapper } = render(async () => free);
  await flushPromises();
  expect(wrapper.find('a').exists()).toBe(false);
  expect(wrapper.text()).not.toContain(t('account.plan.paypalOffer'));
  expect(wrapper.text()).toContain(t('account.plan.supportHint'));
});

it('shows a payment link with the manual review terms only after membership loads', async () => {
  vi.stubEnv('VITE_STUDIO_PAYPAL_LINK', checkout);
  const { wrapper } = render(async () => free);
  expect(wrapper.find('a').exists()).toBe(false);
  await flushPromises();
  const anchor = wrapper.get('a');
  expect(anchor.attributes('href')).toBe(checkout);
  expect(anchor.attributes('rel')).toBe('noopener noreferrer');
  expect(anchor.attributes('target')).toBe('_blank');
  expect(anchor.attributes('referrerpolicy')).toBe('no-referrer');
  expect(anchor.text()).toContain(t('account.plan.paypalOpen'));
  expect(wrapper.text()).toContain(t('account.plan.paypalOffer'));
  expect(wrapper.text()).toContain(t('account.plan.paypalReview'));
  expect(wrapper.text()).toContain(t('account.plan.copyId'));
  expect(wrapper.get('dt').text()).toContain(t('account.plan.current'));
});

it.each([
  { hasPassword: true, googleLinked: true, methods: [accessCopy.en.password, 'Google'] },
  { hasPassword: true, googleLinked: false, methods: [accessCopy.en.password] },
  { hasPassword: false, googleLinked: true, methods: ['Google'] },
])('lists only confirmed login methods ($methods) next to the verified email', async ({ hasPassword, googleLinked, methods }) => {
  const { wrapper } = render(async () => ({ ...free, hasPassword, googleLinked }));
  await flushPromises();
  const profile = wrapper.get('.hosted-profile');
  expect(profile.get('.account-summary__name').text()).toBe(free.email);
  expect(profile.get('.account-summary__status').text()).toContain(t('account.verify.verified'));
  expect(profile.findAll('.hosted-profile__methods li').map(item => item.text())).toEqual(methods);
});

it('keeps the session identity available on a deployment without plans', async () => {
  const api = { load: async () => undefined, requestVerification: vi.fn(), confirmVerification: vi.fn() };
  const wrapper = mountWithPlugins(HostedPlanPanel, { props: { email: free.email, api } });
  await flushPromises();
  expect(wrapper.get('.account-summary__name').text()).toBe(free.email);
  expect(wrapper.text()).not.toContain(t('account.verify.verified'));
  expect(wrapper.find('.hosted-plan').exists()).toBe(false);
});
