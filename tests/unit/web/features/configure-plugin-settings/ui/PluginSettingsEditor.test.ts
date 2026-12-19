import { enableAutoUnmount, type VueWrapper } from '@vue/test-utils';
import { afterEach, expect, it } from 'vitest';
import PluginSettingsEditor from '@/features/configure-plugin-settings/ui/PluginSettingsEditor.vue';
import { i18n } from '@/shared/i18n/i18n.ts';
import { mountWithPlugins } from '@/shared/lib/testing/mount.ts';
import { defined, PLUGIN_ID } from '../../../../../shared/index.ts';

enableAutoUnmount(afterEach);

const t = (key: string) => i18n.global.t(key);
function button(wrapper: VueWrapper, key: string) {
  return defined(wrapper.findAll('button').find((entry) => entry.text() === t(key)));
}

function mountSettings() {
  return mountWithPlugins(PluginSettingsEditor, { props: {
    pluginId: PLUGIN_ID.acmeTts,
    testActionId: 'test',
    actionOptions: {},
    settings: {
      schema: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          config: { type: 'object', default: { enabled: false } },
        },
      },
      uiHints: { presets: [{ id: 'sample', icon: 'gear', tone: 'accent', values: { name: 'sample', unknown: true } }] },
      values: { name: 'first' },
    },
  } });
}

it('applies editable preset values and waits for the host acknowledgement before reporting success', async () => {
  const wrapper = mountSettings();
  const preset = wrapper.get('button[role="radio"]');
  expect(preset.find('[data-tone="accent"]').exists()).toBe(true);
  await preset.trigger('click');
  expect(preset.attributes('aria-checked')).toBe('true');
  expect(button(wrapper, 'plugins.settings.test').attributes('disabled')).toBeDefined();
  await button(wrapper, 'schemaSettings.save').trigger('click');
  expect(wrapper.emitted('save')).toEqual([[PLUGIN_ID.acmeTts, { name: 'sample' }]]);
  expect(wrapper.find('.plugin-settings__saved').exists()).toBe(false);
  await wrapper.setProps({ savedRevision: 1 });
  expect(wrapper.get('.plugin-settings__saved').text()).toBe(t('plugins.settings.saved'));
});

it('prevents saving and testing invalid JSON and clears the invalid editor on discard', async () => {
  const wrapper = mountSettings();
  await wrapper.get('textarea').setValue('{');
  expect(button(wrapper, 'schemaSettings.save').attributes('disabled')).toBeDefined();
  expect(button(wrapper, 'plugins.settings.test').attributes('disabled')).toBeDefined();
  expect(wrapper.get('button[role="radio"]').attributes('disabled')).toBeDefined();
  await button(wrapper, 'schemaSettings.discard').trigger('click');
  expect(button(wrapper, 'plugins.settings.test').attributes('disabled')).toBeUndefined();
  expect(wrapper.emitted('save')).toBeUndefined();
});
