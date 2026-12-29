import { enableAutoUnmount } from '@vue/test-utils';
import { h } from 'vue';
import { afterEach, expect, it, vi } from 'vitest';
import { accessCopy } from '@/features/cloud-account/model/access-copy.ts';
import AccountAccessForm from '@/features/cloud-account/ui/AccountAccessForm.vue';
import { mountWithPlugins } from '@/shared/lib/testing/mount.ts';
import { defined } from '@tests/shared/index.ts';

enableAutoUnmount(afterEach);

it('leaves no provider group or separator when only email is configured', () => {
  const wrapper = mountWithPlugins(AccountAccessForm, {
    props: { busy: false, authenticate: async () => undefined },
  });
  expect(wrapper.find('fieldset').exists()).toBe(false);
  expect(wrapper.text()).toContain(accessCopy.en.subtitle);
});

it('keeps provider actions separate from passwords and in sync with the selected mode', async () => {
  const authenticate = vi.fn(async () => undefined);
  const providers = vi.fn(() => h('button', 'Another method'));
  const wrapper = mountWithPlugins(AccountAccessForm, {
    props: { busy: false, authenticate },
    slots: { providers },
  });
  const methods = wrapper.get('fieldset');
  expect(methods.get('legend').text()).toBe(accessCopy.en.otherMethods);
  expect(wrapper.find('form fieldset').exists()).toBe(false);
  await methods.get('button').trigger('click');
  expect(authenticate).not.toHaveBeenCalled();

  await wrapper.get('#login-email').setValue('visitor@example.test');
  await wrapper.get('#login-password').setValue('example-only');
  const register = wrapper.findAll('button').find(button => button.text() === accessCopy.en.register);
  await defined(register, 'register button').trigger('click');
  expect(wrapper.text()).toContain(accessCopy.en.registerSubtitle);
  expect(providers).toHaveBeenLastCalledWith({ registering: true, busy: false });

  await wrapper.setProps({ busy: true });
  expect(methods.attributes('disabled')).toBeDefined();
  expect(providers).toHaveBeenLastCalledWith({ registering: true, busy: true });
});
