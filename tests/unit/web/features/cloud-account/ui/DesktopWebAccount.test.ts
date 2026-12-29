import { enableAutoUnmount, flushPromises } from '@vue/test-utils';
import { afterEach, expect, it, vi } from 'vitest';
import { passwordCopy } from '@/features/cloud-account/model/password-copy.ts';
import PasswordForm from '@/features/cloud-account/ui/PasswordForm.vue';
import { accessCopy } from '@/features/cloud-account/model/access-copy.ts';
import CloudAccountEditor from '@/features/cloud-account/ui/CloudAccountEditor.vue';
import DesktopWebAccount from '@/features/cloud-account/ui/DesktopWebAccount.vue';
import PortableAccount from '@/features/cloud-account/ui/PortableAccount.vue';
import { ControlCallError } from '@/shared/api/control-contracts.ts';
import { createFakeControlClient, storePlugins } from '@/shared/lib/testing/fake-control-client.ts';
import { mountWithPlugins } from '@/shared/lib/testing/mount.ts';
import { ACCOUNT_STATE, RPC, defined } from '@tests/shared/index.ts';

enableAutoUnmount(afterEach);
afterEach(() => vi.unstubAllGlobals());
const email = 'desktop@example.test';
const valid = 'demo-8!🌹';
const signedOut = { signedIn: false };
const signedIn = { signedIn: true, email, expiresAt: Math.floor(Date.now() / 1000) + 3600 };
const documents = [{ id: 'preferences', revision: 5 }];
const inventory = { signedIn: true, documents };

async function setup(handler: Parameters<typeof createFakeControlClient>[0], syncTools = false) {
  const { client, calls } = createFakeControlClient(handler);
  const wrapper = mountWithPlugins(DesktopWebAccount, {
    global: { plugins: storePlugins(client) },
    slots: syncTools ? { default: CloudAccountEditor } : {},
  });
  await flushPromises();
  return { wrapper, calls };
}

it('registers from desktop at eight characters and keeps its session separate from browser storage', async () => {
  const { wrapper, calls } = await setup(method => {
    if (method === RPC.webAccountDocuments) return inventory;
    return method === RPC.webAccountRegister ? signedIn : signedOut;
  });
  const register = wrapper.findAll('button').find(button => button.text() === accessCopy.en.register);
  await defined(register, 'register button').trigger('click');
  await wrapper.get('#login-email').setValue(email);
  await wrapper.get('#login-password').setValue('demo-7🌹');
  await wrapper.get('form').trigger('submit');
  expect(wrapper.get('[role=status]').text()).toContain('8 to 128');
  expect(calls.map(call => call.method)).toEqual([RPC.webAccountStatus]);
  await wrapper.get('#login-password').setValue(valid);
  await wrapper.get('form').trigger('submit');
  await flushPromises();
  expect(calls.at(-2)).toEqual({ method: RPC.webAccountRegister, params: { email, password: valid } });
  expect(calls.at(-1)).toEqual({ method: RPC.webAccountDocuments, params: {} });
  expect(wrapper.text()).toContain('preferences · r5');
  expect(wrapper.text()).toContain(email);
  expect(wrapper.find('input').exists()).toBe(false);
  expect(sessionStorage.getItem('tiktools-web-session')).toBeNull();
  await wrapper.get('button').trigger('click');
  await flushPromises();
  expect(calls.at(-1)?.method).toBe(RPC.webAccountLogout);
  expect(wrapper.text()).not.toContain('preferences · r5');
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
    if (method === RPC.webAccountDocuments) return inventory;
    if (method === RPC.webAccountLogout) throw new ControlCallError('logout_unconfirmed', 'offline');
    return signedIn;
  });
  expect(wrapper.text()).toContain(email);
  await wrapper.get('button').trigger('click');
  await flushPromises();
  expect(wrapper.get('[role=status]').text()).toContain('Server sign-out could not be confirmed');
  expect(wrapper.text()).not.toContain(email);
});

it('presents one login even if the old sync account previously failed', async () => {
  const { wrapper, calls } = await setup(method => {
    if (method === RPC.webAccountStatus) return signedOut;
    return { state: ACCOUNT_STATE.signedOut, error: 'legacy outage' };
  }, true);
  expect(wrapper.findAll('form')).toHaveLength(1);
  expect(wrapper.findComponent(CloudAccountEditor).exists()).toBe(false);
  expect(wrapper.text()).not.toContain('legacy outage');
  expect(wrapper.find('.desktop-account__switch').exists()).toBe(false);
  expect(calls.some(call => call.method === RPC.cloudLoginBegin)).toBe(false);
});

it('switches explicitly to a custom sync server without sharing account fields', async () => {
  vi.stubGlobal('__tiktoolsCustomSyncAvailable', true);
  const { wrapper, calls } = await setup(method =>
    method === RPC.webAccountStatus ? signedOut : { state: ACCOUNT_STATE.signedOut }, true);
  await wrapper.get('#login-email').setValue(email);
  await wrapper.get('#login-password').setValue(valid);
  await wrapper.get('.desktop-account__switch').trigger('click');
  await flushPromises();
  expect(wrapper.findComponent(CloudAccountEditor).exists()).toBe(true);
  expect(wrapper.find('#login-password').exists()).toBe(false);
  expect(calls.every(call => Object.keys(call.params ?? {}).length === 0)).toBe(true);
  await wrapper.get('.desktop-account__switch').trigger('click');
  expect(wrapper.get<HTMLInputElement>('#login-password').element.value).toBe('');
});

it('keeps an existing backup session accessible separately from the web account', async () => {
  const { wrapper } = await setup(method => {
    if (method === RPC.webAccountDocuments) return inventory;
    if (method === RPC.webAccountStatus) return signedIn;
    if (method === RPC.cloudStatus) return { state: ACCOUNT_STATE.signedIn, email: 'sync@example.test' };
    if (method === RPC.cloudBackupList) return { items: [] };
    return null;
  }, true);
  expect(wrapper.text()).toContain(email);
  expect(wrapper.text()).not.toContain('sync@example.test');
  await wrapper.get('.desktop-account__switch').trigger('click');
  await flushPromises();
  expect(wrapper.text()).toContain('sync@example.test');
  expect(wrapper.text()).not.toContain(email);
  expect(wrapper.find('.cloud-workspace__main').exists()).toBe(true);
});

it('drops account identity if the server revokes the session during the document read', async () => {
  const { wrapper } = await setup(method => method === RPC.webAccountStatus ? signedIn : signedOut);
  expect(wrapper.find('#login-email').exists()).toBe(true);
  expect(wrapper.text()).not.toContain(email);
});

it('refreshes the displayed cloud revisions without replacing local settings', async () => {
  let revision = 3;
  const { wrapper, calls } = await setup(method => {
    if (method === RPC.webAccountStatus) return signedIn;
    return { signedIn: true, documents: [{ id: 'preferences', revision }] };
  });
  expect(wrapper.text()).toContain('preferences · r3');
  revision++;
  await wrapper.get(`button[aria-label="${accessCopy.en.refreshDocuments}"]`).trigger('click');
  await flushPromises();
  expect(wrapper.text()).toContain('preferences · r4');
  expect(calls.map(call => call.method)).toEqual([
    RPC.webAccountStatus, RPC.webAccountDocuments, RPC.webAccountStatus, RPC.webAccountDocuments,
  ]);
});

it('allows sign-out when documents cannot be read', async () => {
  const { wrapper, calls } = await setup(method => {
    if (method === RPC.webAccountDocuments) throw new Error('private reason');
    return method === RPC.webAccountStatus ? signedIn : signedOut;
  });
  expect(wrapper.text()).toContain('Cloud documents could not be loaded');
  expect(wrapper.text()).not.toContain('private reason');
  await wrapper.get('.account-summary button').trigger('click');
  await flushPromises();
  expect(calls.at(-1)?.method).toBe(RPC.webAccountLogout);
});

it('uses the shared account summary without adding a second sign-out on web', () => {
  const wrapper = mountWithPlugins(PortableAccount, { props: { email, documents } });
  expect(wrapper.text()).toContain(email);
  expect(wrapper.text()).toContain('preferences · r5');
  expect(wrapper.find('button').exists()).toBe(false);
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

const launch = '.account-access__providers button';
const codeField = '#desktop-code';
const grant = 'ab'.repeat(16);

it('starts Google without forwarding passwords and exchanges only a complete code', async () => {
  const { wrapper, calls } = await setup(method => {
    if (method === RPC.webAccountGoogleBegin) return { started: true };
    if (method === RPC.webAccountGoogleComplete) return signedIn;
    if (method === RPC.webAccountDocuments) return inventory;
    return signedOut;
  });
  await wrapper.get('#login-password').setValue(valid);
  await wrapper.get(launch).trigger('click');
  await flushPromises();
  expect(calls.at(-1)).toEqual({ method: RPC.webAccountGoogleBegin, params: { locale: 'en' } });
  expect(wrapper.find('#login-password').exists()).toBe(false);
  await wrapper.get(codeField).setValue('bad');
  await wrapper.get('form').trigger('submit');
  expect(calls).toHaveLength(2);
  await wrapper.get(codeField).setValue(' ' + grant + ' ');
  await wrapper.get('form').trigger('submit');
  await flushPromises();
  expect(calls.at(-2)).toEqual({ method: RPC.webAccountGoogleComplete, params: { code: grant } });
  expect(calls.at(-1)?.method).toBe(RPC.webAccountDocuments);
  expect(wrapper.text()).toContain(email);
  expect(wrapper.find(codeField).exists()).toBe(false);
});

it('clears rejected codes and cancels when the user leaves', async () => {
  const { wrapper, calls } = await setup(method => {
    if (method === RPC.webAccountGoogleBegin) return { started: true };
    if (method === RPC.webAccountGoogleComplete) throw new ControlCallError('invalid_desktop_code', grant);
    return signedOut;
  });
  await wrapper.get(launch).trigger('click');
  await flushPromises();
  await wrapper.get(codeField).setValue(grant);
  await wrapper.get('form').trigger('submit');
  await flushPromises();
  expect(wrapper.get('[role=alert]').text()).toContain('invalid or expired');
  expect(wrapper.get<HTMLInputElement>(codeField).element.value).toBe('');
  expect(wrapper.html()).not.toContain(grant);
  await wrapper.get('button[type=button]').trigger('click');
  await flushPromises();
  expect(calls.at(-1)?.method).toBe(RPC.webAccountGoogleCancel);
  expect(wrapper.get(launch).text()).toContain('Google');
  await wrapper.get(launch).trigger('click');
  await flushPromises();
  wrapper.unmount();
  expect(calls.at(-1)?.method).toBe(RPC.webAccountGoogleCancel);
});

it('explains unavailable recovery without submitting an email or keeping login credentials', async () => {
  const { wrapper, calls } = await setup(method => {
    if (method === RPC.webAccountPasswordOptions) return { reset: false };
    return signedOut;
  });
  await wrapper.get('#login-password').setValue(valid);
  const forgot = wrapper.findAll('button').find(button => button.text() === passwordCopy.en.forgot);
  await defined(forgot, 'password recovery').trigger('click');
  await flushPromises();
  expect(wrapper.text()).toContain(passwordCopy.en.disabled);
  expect(wrapper.find('input').exists()).toBe(false);
  await wrapper.get('form button').trigger('click');
  expect(wrapper.get<HTMLInputElement>('#login-password').element.value).toBe('');
  expect(calls.map(call => call.method)).toEqual([RPC.webAccountStatus, RPC.webAccountPasswordOptions]);
});

it('uses private account calls and clears an expired reset code without repeating the request', async () => {
  const { wrapper, calls } = await setup(method => {
    if (method === RPC.webAccountPasswordOptions) return { reset: true };
    if (method === RPC.webAccountPasswordRequest) return { ok: true };
    if (method === RPC.webAccountPasswordReset) throw new ControlCallError('invalid_reset_code', 'private error');
    return signedOut;
  });
  const forgot = wrapper.findAll('button').find(button => button.text() === passwordCopy.en.forgot);
  await defined(forgot, 'password recovery').trigger('click');
  await flushPromises();
  await wrapper.get('#password-email').setValue(email);
  await wrapper.get('form').trigger('submit');
  await flushPromises();
  expect(calls.at(-1)).toEqual({ method: RPC.webAccountPasswordRequest, params: { email } });
  const code = 'ab'.repeat(16);
  await wrapper.get('#password-code').setValue(code);
  await wrapper.get('#password-next').setValue(valid);
  await wrapper.get('#password-confirm').setValue(valid);
  await wrapper.get('form').trigger('submit');
  await flushPromises();
  expect(calls).toHaveLength(4);
  expect(calls.at(-1)).toEqual({ method: RPC.webAccountPasswordReset, params: { email, code, newPassword: valid } });
  expect(wrapper.get('[role=alert]').text()).toBe(passwordCopy.en.badCode);
  expect(wrapper.get<HTMLInputElement>('#password-code').element.value).toBe('');
  expect(wrapper.get<HTMLInputElement>('#password-next').element.value).toBe('');
});

it('leaves the desktop workspace after a confirmed password change', async () => {
  const { wrapper, calls } = await setup(method => {
    if (method === RPC.webAccountPasswordOptions) return { reset: false, hasPassword: true };
    if (method === RPC.webAccountPasswordChange) return { ok: true };
    if (method === RPC.webAccountDocuments) return inventory;
    return signedIn;
  });
  const change = wrapper.findAll('button').find(button => button.text() === passwordCopy.en.change);
  await defined(change, 'password change').trigger('click');
  await flushPromises();
  const form = wrapper.getComponent(PasswordForm);
  const newPassword = 'different-fixture';
  await form.get('#password-current').setValue(valid);
  await form.get('#password-next').setValue(newPassword);
  await form.get('#password-confirm').setValue(newPassword);
  await form.trigger('submit');
  await flushPromises();
  expect(calls.at(-1)).toEqual({
    method: RPC.webAccountPasswordChange,
    params: { currentPassword: valid, newPassword },
  });
  expect(wrapper.text()).toContain(passwordCopy.en.saved);
  expect(wrapper.text()).not.toContain(email);
});
