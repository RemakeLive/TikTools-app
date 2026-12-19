import { testMessage, translator } from '@/shared/i18n/test-message.ts';
import { activateLocale, i18n } from '@/shared/i18n/i18n.ts';
import { enableAutoUnmount } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import { defineComponent, h, nextTick, ref } from 'vue';
import type { JsonObject } from '../../../../../../src/automation/types.ts';
import { mountWithPlugins } from '@/shared/lib/testing/mount.ts';
import BaseSchemaForm from '../../../../../../src/web/shared/ui/schema-form/BaseSchemaForm.vue';

const t = translator();

enableAutoUnmount(afterEach);

const schema: JsonObject = {
  properties: {
    name: { type: 'string', title: 'Name' },
    enabled: { type: 'boolean', title: 'Enabled' },
    mode: { type: 'string', title: 'Mode', enum: ['local', 'remote'] },
    url: { type: 'string', title: 'Server URL' },
    retries: { type: 'integer', title: 'Retries' },
  },
};

const uiHints: JsonObject = {
  fields: {
    url: { showIf: { key: 'mode', equals: ['remote'] } },
    retries: { advanced: true },
  },
};

function mountForm(initial: JsonObject, fieldErrors: Record<string, string> = {}) {
  const values = ref<JsonObject>(initial);
  const Host = defineComponent({
    setup: () => () =>
      h(BaseSchemaForm, {
        schema,
        uiHints,
        fieldErrors,
        modelValue: values.value,
        'onUpdate:modelValue': (next: JsonObject) => (values.value = next),
      }),
  });
  return { wrapper: mountWithPlugins(Host, { attachTo: document.body }), values };
}

describe('BaseSchemaForm', () => {
  it('reports structured draft errors independently of model updates and clears them when fields disappear', async () => {
    const wrapper = mountWithPlugins(BaseSchemaForm, { props: {
      schema: { properties: { options: { type: 'object' }, steps: { type: 'array' } } },
      modelValue: { options: {}, steps: [] },
    } });
    await wrapper.get('textarea[aria-label="options"]').setValue('[]');
    const message = wrapper.get('[role="status"]').text();
    expect(message).not.toBe('');
    expect(wrapper.emitted('draftErrors')).toEqual([[{ options: message }]]);
    await wrapper.get('textarea[aria-label="steps"]').setValue('[');
    expect(wrapper.emitted('draftErrors')?.at(-1)).toEqual([{ options: message, steps: expect.any(String) }]);
    expect(wrapper.emitted('update:modelValue')).toBeUndefined();
    await wrapper.get('textarea[aria-label="options"]').setValue('{"size":3}');
    expect(wrapper.emitted('update:modelValue')).toEqual([[{ options: { size: 3 }, steps: [] }]]);
    expect(wrapper.emitted('draftErrors')?.at(-1)).toEqual([{ steps: expect.any(String) }]);
    await wrapper.setProps({ schema: { properties: {} } });
    expect(wrapper.emitted('draftErrors')?.at(-1)).toEqual([{}]);
  });

  it('adapts gift suggestions, custom values and localized details', async () => {
    await activateLocale('en');
    const value = ref<JsonObject>({ gift: '' });
    const giftSchema: JsonObject = { properties: { gift: { type: 'string', title: 'Gift' } } };
    const hints: JsonObject = { fields: { gift: { picker: 'gift' } } };
    const options = { gift: [{ value: 'rose', label: 'Rose', meta: { iconUrl: '/rose.png', diamondCount: 1234 } }] };
    const Host = defineComponent({
      setup: () => () => h(BaseSchemaForm, {
        schema: giftSchema,
        uiHints: hints,
        fieldOptions: options,
        modelValue: value.value,
        'onUpdate:modelValue': (next: JsonObject) => {
          value.value = next;
        },
      }),
    });
    const wrapper = mountWithPlugins(Host, { attachTo: document.body });
    try {
      const input = wrapper.get<HTMLInputElement>('input[role="combobox"]');
      await input.trigger('click');
      const option = document.querySelector('[role="option"]');
      expect(option?.querySelector('img')?.getAttribute('src')).toBe('/rose.png');
      expect(option?.textContent).toContain(testMessage('en', 'schemaForm.diamonds', { count: i18n.global.n(1234) }));
      await activateLocale('es');
      await nextTick();
      expect(option?.textContent).toContain(testMessage('es', 'schemaForm.diamonds', { count: i18n.global.n(1234) }));
      await input.setValue('custom-gift');
      await input.trigger('keydown', { key: 'Escape' });
      await input.trigger('click');
      await input.setValue('custom-gift');
      await input.trigger('keydown', { key: 'Enter' });
      expect(value.value.gift).toBe('custom-gift');
    } finally {
      await activateLocale('en');
    }
  });

  it('renders one labelled control per visible field', () => {
    const { wrapper } = mountForm({ mode: 'local' });
    const labels = wrapper.findAll('label').map((label) => label.text());
    expect(labels).toEqual(expect.arrayContaining(['Name', 'Enabled', 'Mode']));
    expect(wrapper.text()).not.toContain('Server URL');
    expect(wrapper.text()).toContain(t('schemaForm.advanced'));
  });

  it('writes typed values back to the model', async () => {
    const { wrapper, values } = mountForm({ mode: 'local' });
    await wrapper.get('input[type="text"]').setValue('Studio');
    await wrapper.get('input[type="checkbox"]').setValue(true);
    expect(values.value).toMatchObject({ name: 'Studio', enabled: true, mode: 'local' });
  });

  it('reveals conditional fields when their condition holds', async () => {
    const { wrapper } = mountForm({ mode: 'remote' });
    expect(wrapper.text()).toContain('Server URL');
  });

  it('shows field errors next to the control', () => {
    const { wrapper } = mountForm({ mode: 'remote' }, { url: 'Enter a valid address.' });
    expect(wrapper.text()).toContain('Enter a valid address.');
  });
});

describe('connection settings switches', () => {
  it('opts into switches without changing the default automation controls', () => {
    const schema = { type: 'object', properties: { enabled: { type: 'boolean', title: 'Enabled' } } };
    const switched = mountWithPlugins(BaseSchemaForm, { props: { schema, modelValue: { enabled: true }, switches: true } });
    expect(switched.get('input').attributes('role')).toBe('switch');
    const unchanged = mountWithPlugins(BaseSchemaForm, { props: { schema, modelValue: { enabled: true } } });
    expect(unchanged.get('input').attributes('role')).not.toBe('switch');
  });
});
