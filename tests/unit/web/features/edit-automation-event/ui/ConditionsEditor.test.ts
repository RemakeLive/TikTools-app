import { setPluginEventTypes } from '../../../../../../src/automation/event-registry.ts';
import { pluginEventType, text } from '../../../../support/automation.ts';
import { enableAutoUnmount } from '@vue/test-utils';
import { afterEach, expect, it } from 'vitest';
import { nextTick } from 'vue';
import type { EventFilter } from '../../../../../../src/automation/behavior/types.ts';
import ConditionsEditor from '@/features/edit-automation-event/ui/ConditionsEditor.vue';
import { i18n } from '@/shared/i18n/i18n.ts';
import { mountWithPlugins } from '@/shared/lib/testing/mount.ts';
import BaseSearchSelect from '@/shared/ui/search-select/BaseSearchSelect.vue';
import { defined, EVENT_KIND } from '../../../../../shared/index.ts';

enableAutoUnmount(afterEach);

function mountRows() {
  const first: EventFilter = { path: 'event.user.uniqueId', operator: 'eq', value: 'first' };
  const second: EventFilter = { ...first, value: 'second', as: 'viewer' };
  const wrapper = mountWithPlugins(ConditionsEditor, { attachTo: document.body, props: {
    filters: [first, second], trigger: EVENT_KIND.tiktokChat, gifts: [], viewers: [],
  } });
  function picker(index: number) {
    const input = defined(wrapper.findAllComponents(BaseSearchSelect)[index]);
    const update = input.vm.$.vnode.props?.['onUpdate:modelValue'];
    if (typeof update !== 'function') throw new Error('Missing picker update');
    return (value: string) => update(value);
  }
  function changed() {
    return defined(wrapper.emitted<[{ filters: EventFilter[] }]>('change')?.at(-1))[0].filters;
  }
  async function openMenu() {
    await wrapper.get('.condition-builder__actions button').trigger('click');
    await nextTick();
  }
  async function select(action: string) {
    const label = i18n.global.t('automations.conditions.' + action);
    defined([...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find(item => item.textContent === label)).click();
    await nextTick();
  }
  return { wrapper, first, second, picker, changed, openMenu, select };
}

it('ignores a removed viewer picker and keeps the surviving picker live', async () => {
  const { wrapper, picker, openMenu, select, changed, second } = mountRows();
  const removed = picker(0);
  const survivor = picker(1);
  await openMenu();
  await select('remove');
  expect(changed()).toEqual([second]);
  await wrapper.setProps({ filters: changed() });
  removed('late');
  expect(wrapper.emitted('change')).toHaveLength(1);
  survivor('current');
  expect(changed()).toEqual([{ ...second, value: 'current' }]);
});

it('keeps a viewer picker on its original filter through duplication and reorder', async () => {
  const { wrapper, picker, openMenu, select, changed, first, second } = mountRows();
  const survivor = picker(1);
  await openMenu();
  await select('duplicate');
  const filters = changed();
  await wrapper.setProps({ filters });
  survivor('after copy');
  expect(changed()).toEqual([first, first, { ...second, value: 'after copy' }]);
  const edited = changed();
  await wrapper.setProps({ filters: [...edited].reverse() });
  survivor('after move');
  expect(changed()).toEqual([{ ...second, value: 'after move' }, first, first]);
});

it('invalidates old pickers when equal filters come from a replacement record', async () => {
  const { wrapper, first, second, picker } = mountRows();
  const previous = picker(0);
  await wrapper.setProps({ filters: [{ ...first }, { ...second }] });
  previous('late');
  expect(wrapper.emitted('change')).toBeUndefined();
});

it('keeps an open row menu on its filter when the list reorders', async () => {
  const { wrapper, openMenu, select, changed, first, second } = mountRows();
  await openMenu();
  await wrapper.setProps({ filters: [second, first] });
  await select('remove');
  expect(changed()).toEqual([second]);
});

it('does not record a key on a neighbor when the recording filter disappears', async () => {
  const trigger = EVENT_KIND.hotkeyPressed;
  const path = 'event.data.key';
  setPluginEventTypes([pluginEventType({
    type: trigger,
    fields: [{ path, kind: 'text', label: text('Key'), options: [{ value: 'a' }, { value: 'b' }] }],
  })]);
  try {
    const first: EventFilter = { path, operator: 'eq', value: 'a' };
    const second: EventFilter = { ...first, value: 'b' };
    const wrapper = mountWithPlugins(ConditionsEditor, { props: {
      trigger, filters: [first, second], gifts: [], viewers: [],
    } });
    const record = i18n.global.t('automations.conditions.record');
    await wrapper.get(`button[aria-label="${record}"]`).trigger('click');
    await wrapper.setProps({ filters: [second] });
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }));
    expect(wrapper.emitted('change')).toBeUndefined();
  } finally {
    setPluginEventTypes([]);
  }
});
