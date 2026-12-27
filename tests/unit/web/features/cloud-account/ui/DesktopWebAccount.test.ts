import { enableAutoUnmount, flushPromises } from '@vue/test-utils';
import { afterEach, expect, it } from 'vitest';
import DesktopWebAccount from '@/features/cloud-account/ui/DesktopWebAccount.vue';
import { ControlCallError } from '@/shared/api/control-contracts.ts';
import { createFakeControlClient, storePlugins } from '@/shared/lib/testing/fake-control-client.ts';
import { mountWithPlugins } from '@/shared/lib/testing/mount.ts';
import { RPC } from '@tests/shared/index.ts';

enableAutoUnmount(afterEach);
const email = 'desktop@example.test';
const valid = 'demo-8!🌹';
const signedOut = { signedIn: false };
const signedIn = { signedIn: true, email, expiresAt: Math.floor(Date.now() / 1000) + 3600 };

async function setup(handler: Parameters<typeof createFakeControlClient>[0]) {
  const { client, calls } = createFakeControlClient(handler);
  const wrapper = mountWithPlugins(DesktopWebAccount, { global: { plugins: storePlugins(client) } });
  await flushPromises();
  return { wrapper, calls };
}

it('registers from desktop at eight characters and keeps its session separate from browser storage', async () => {
  const { wrapper, calls } = await setup(method => method === RPC.webAccountRegister ? signedIn : signedOut);
  await wrapper.get('.web-login__switch button').trigger('click');
  await wrapper.get('#login-email').setValue(email);
  await wrapper.get('#login-password').setValue('demo-7🌹');
  await wrapper.get('form').trigger('submit');
  expect(wrapper.get('[role=status]').text()).toContain('8 to 128');
  expect(calls.map(call => call.method)).toEqual([RPC.webAccountStatus]);
  await wrapper.get('#login-password').setValue(valid);
  await wrapper.get('form').trigger('submit');
  await flushPromises();
  expect(calls.at(-1)).toEqual({ method: RPC.webAccountRegister, params: { email, password: valid } });
  expect(wrapper.text()).toContain(email);
  expect(wrapper.find('input').exists()).toBe(false);
  expect(sessionStorage.getItem('tiktools-web-session')).toBeNull();
  await wrapper.get('button').trigger('click');
  await flushPromises();
  expect(calls.at(-1)?.method).toBe(RPC.webAccountLogout);
  expect(wrapper.get<HTMLInputElement>('#login-password').element.value).toBe('');
});

it('clears rejected credentials and reports a localized error without displaying host details', async () => {
  const { wrapper } = await setup(method => {
    if (method === RPC.webAccountLogin) throw new ControlCallError('invalid_credentials', 'internal details');
    return signedOut;
  });
  await wrapper.get('#login-email').setValue(email);
  await wrapper.get('#login-password').setValue(valid);
  await wrapper.get('form').trigger('submit');
  await flushPromises();
  expect(wrapper.get('[role=status]').text()).toContain('Sign-in failed');
  expect(wrapper.text()).not.toContain('internal details');
  expect(wrapper.get<HTMLInputElement>('#login-password').element.value).toBe('');
});

it('restores the native session on return and explains unconfirmed revocation', async () => {
  const { wrapper } = await setup(method => {
    if (method === RPC.webAccountLogout) throw new ControlCallError('logout_unconfirmed', 'offline');
    return signedIn;
  });
  expect(wrapper.text()).toContain(email);
  await wrapper.get('button').trigger('click');
  await flushPromises();
  expect(wrapper.get('[role=status]').text()).toContain('Server sign-out could not be confirmed');
  expect(wrapper.text()).not.toContain(email);
});

it('still lets the user sign out locally when the session check is offline', async () => {
  const { wrapper, calls } = await setup(method => {
    if (method === RPC.webAccountLogout) throw new ControlCallError('logout_unconfirmed', 'offline');
    throw new ControlCallError('account_unavailable', 'offline');
  });
  const button = wrapper.findAll('button').find(item => item.text() === 'Sign out');
  if (!button) throw new Error('Missing local sign-out option');
  await button.trigger('click');
  await flushPromises();
  expect(calls.map(call => call.method)).toEqual([RPC.webAccountStatus, RPC.webAccountLogout]);
  expect(wrapper.get('[role=status]').text()).toContain('Server sign-out could not be confirmed');
  expect(wrapper.get<HTMLInputElement>('#login-password').element.value).toBe('');
});
