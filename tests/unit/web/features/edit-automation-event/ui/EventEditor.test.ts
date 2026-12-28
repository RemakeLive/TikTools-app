import { recordOutcome } from '@automation/behavior/filter-simulation.ts';
import { TIKTOK_PROVIDER_ID } from '@automation/live-topics.ts';
import { behaviorRun } from '@tests/unit/support/automation.ts';
import EventConditionsSection from '@/features/edit-automation-event/ui/EventConditionsSection.vue';
import ConditionsEditor from '@/features/edit-automation-event/ui/ConditionsEditor.vue';
import { DOMWrapper, enableAutoUnmount, type VueWrapper } from '@vue/test-utils';
import { afterEach, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import type { EventFilter, LiveAction, LiveEvent } from '@automation/behavior/types.ts';
import { cloneRecord, createEvent } from '@/entities/automation/lib/automation-records.ts';
import { i18n } from '@/shared/i18n/i18n.ts';
import { mountWithPlugins } from '@/shared/lib/testing/mount.ts';
import EventEditor from '@/features/edit-automation-event/ui/EventEditor.vue';
import { ACTION_TYPE, EVENT_KIND, defined } from '@tests/shared/index.ts';

enableAutoUnmount(afterEach);
const t = (key: string) => i18n.global.t(key);
function button(wrapper: VueWrapper, key: string) {
  return defined(wrapper.findAll('button').find((item) => item.attributes('aria-label') === t(key)));
}
function mountEditor() {
  const event: LiveEvent = { ...createEvent('Original'), trigger: EVENT_KIND.liveChat, actionIds: ['first', 'second'] };
  const actions: LiveAction[] = ['first', 'second'].map((id) => ({
    schemaVersion: 2, id, name: id, enabled: true, typeId: ACTION_TYPE.coreLog, config: { message: id },
  }));
  const wrapper = mountWithPlugins(EventEditor, { attachTo: document.body, props: {
    event, baseline: event, actions, eventTypes: [], gifts: [], viewers: [], testRuns: [],
  } });
  return { event, wrapper };
}

it('combines action ordering, run mode and cooldown edits into one draft before explicit save', async () => {
  const { event, wrapper } = mountEditor();
  await wrapper.get('input[placeholder="' + t('automations.editor.name') + '"]').setValue('Edited');
  await button(wrapper, 'automations.event.reorder').trigger('keydown', { key: 'ArrowDown' });
  await button(wrapper, 'automations.event.random').trigger('click');
  const cooldown = wrapper.get('input[role="spinbutton"]');
  await cooldown.setValue('5');
  await cooldown.trigger('blur');
  await button(wrapper, 'automations.event.scopeGlobal').trigger('click');
  expect(wrapper.emitted('save')).toBeUndefined();
  await button(wrapper, 'automations.editor.save').trigger('click');
  const saved = defined(defined(wrapper.emitted<[LiveEvent]>('save'))[0])[0];
  expect(saved).toMatchObject({ name: 'Edited', actionIds: ['second', 'first'], runMode: 'random', cooldownMs: 5000, cooldownScope: 'global' });
  expect(event).toMatchObject({ name: 'Original', actionIds: ['first', 'second'], runMode: 'all', cooldownMs: 0 });
  await wrapper.setProps({ event: cloneRecord(saved) });
  expect(button(wrapper, 'automations.editor.save').attributes('disabled')).toBeUndefined();
  await button(wrapper, 'automations.editor.discard').trigger('click');
  expect(button(wrapper, 'automations.editor.save').attributes('disabled')).toBeDefined();
  expect(defined(defined(wrapper.emitted('change')).at(-1))[0]).toEqual(event);
});

it('reorders actions by dragging the grip with a pointer', async () => {
  const { wrapper } = mountEditor();
  const rows = wrapper.findAll('[data-action-id]');
  expect(rows).toHaveLength(2);
  rows.forEach((row, index) => {
    row.element.getBoundingClientRect = () => new DOMRect(0, index * 40, 0, 40);
  });
  const grip = button(wrapper, 'automations.event.reorder');
  await grip.trigger('pointerdown', { button: 0, pointerId: 1, clientY: 0 });
  await grip.trigger('pointermove', { clientY: 50 });
  await grip.trigger('pointerup', {});
  expect(wrapper.findAll('[data-action-id]').map((row) => row.attributes('data-action-id'))).toEqual(['second', 'first']);
  await button(wrapper, 'automations.editor.save').trigger('click');
  expect(defined(defined(wrapper.emitted<[LiveEvent]>('save'))[0])[0].actionIds).toEqual(['second', 'first']);
});

it('duplicates a condition right below itself from the row action menu', async () => {
  const filters: EventFilter[] = [
    { path: 'event.data.text', operator: 'starts-with', value: '!play' },
  ];
  const event: LiveEvent = { ...createEvent('Original'), enabled: true, trigger: EVENT_KIND.liveChat, filters };
  const wrapper = mountWithPlugins(EventEditor, { attachTo: document.body, props: {
    event, baseline: event, actions: [], eventTypes: [], gifts: [], viewers: [], testRuns: [],
  } });
  await button(wrapper, 'automations.conditions.actions').trigger('click');
  await nextTick();
  const item = defined([...document.querySelectorAll<HTMLElement>('[role="menuitem"]')]
    .find((entry) => entry.textContent === t('automations.conditions.duplicate')));
  item.click();
  await nextTick();
  const changed = defined(defined(wrapper.emitted<[LiveEvent]>('change')).at(-1))[0];
  expect(changed.filters).toEqual([filters[0], filters[0]]);
  expect(changed.filters[0]).not.toBe(changed.filters[1]);
});

it('edits a legacy OR row atomically without losing its capture alias', async () => {
  const event: LiveEvent = {
    ...createEvent('Original'),
    trigger: EVENT_KIND.liveChat,
    matchMode: 'or',
    filters: [],
    anyOf: [
      [{ path: 'event.data.text', operator: 'eq', value: 'first' }],
      [{ path: 'event.data.text', operator: 'starts-with', value: '!play', as: 'command' }],
    ],
  };
  const wrapper = mountWithPlugins(EventEditor, { props: {
    event, baseline: event, actions: [], eventTypes: [], gifts: [], viewers: [], testRuns: [],
  } });
  await defined(wrapper.findAll('.condition-builder__value input')[1]).setValue('!next');
  const changed = defined(wrapper.emitted<[LiveEvent]>('change')?.at(-1))[0];
  expect(changed.matchMode).toBe('or');
  expect(changed.anyOf).toBeUndefined();
  expect(changed.filters).toEqual([
    { path: 'event.data.text', operator: 'eq', value: 'first' },
    { path: 'event.data.text', operator: 'starts-with', value: '!next', as: 'command' },
  ]);
});

it('combines conditions with one global AND/OR toggle and no false missing-value warning', async () => {
  const filters: EventFilter[] = [
    { path: 'event.data.text', operator: 'starts-with', value: '!play' },
    { path: 'event.data.text', operator: 'contains', value: 'vip' },
  ];
  const event: LiveEvent = { ...createEvent('Original'), enabled: true, trigger: EVENT_KIND.liveChat, filters };
  const wrapper = mountWithPlugins(EventEditor, { attachTo: document.body, props: {
    event, baseline: event, actions: [], eventTypes: [], gifts: [], viewers: [], testRuns: [],
  } });
  expect(wrapper.text()).not.toContain(t('automations.conditions.missing'));
  const toggle = defined(wrapper.findAll('button[role="combobox"]')
    .find((item) => item.attributes('aria-label') === t('automations.conditions.matchMode')));
  await toggle.trigger('click');
  await nextTick();
  const option = defined([...document.querySelectorAll<HTMLElement>('[role="option"]')]
    .find((item) => item.textContent?.trim() === t('automations.conditions.matchAny')));
  option.click();
  await nextTick();
  const changed = defined(defined(wrapper.emitted<[LiveEvent]>('change')).at(-1))[0];
  expect(changed.matchMode).toBe('or');
  expect(changed.filters).toEqual(filters);
});

it('configures a real condition template and discards it with the other unsaved edits', async () => {
  const { event, wrapper } = mountEditor();
  await wrapper.get('input[placeholder="' + t('automations.editor.name') + '"]').setValue('Chat command');
  await button(wrapper, 'automations.conditions.templates').trigger('click');
  await nextTick();
  const dialog = new DOMWrapper(defined(document.querySelector<HTMLDialogElement>('dialog[open]')));
  await defined(dialog.findAll('button').find(item => item.attributes('aria-label') === t('automations.conditionPresets.chatCommand'))).trigger('click');
  await nextTick();
  await dialog.get('input').setValue('next');
  expect(defined(dialog.findAll('button').find(item => item.text() === t('automations.conditions.apply'))).attributes('disabled')).toBeDefined();
  await dialog.get('input').setValue('!Next');
  await defined(dialog.findAll('button').find(item => item.text() === t('automations.conditions.apply'))).trigger('click');
  const changed = defined(defined(wrapper.emitted<[LiveEvent]>('change')).at(-1))[0];
  expect(changed.name).toBe('Chat command');
  expect(changed.filters).toEqual([
    { path: 'event.data.prefix', operator: 'eq-text', value: '!' },
    { path: 'event.data.command', operator: 'eq-text', value: 'next' },
  ]);
  expect(changed.matchMode).toBe('and');
  expect(changed.anyOf).toBeUndefined();
  expect(event.filters).toEqual([]);
  expect(wrapper.emitted('save')).toBeUndefined();
  await button(wrapper, 'automations.editor.discard').trigger('click');
  expect(defined(defined(wrapper.emitted('change')).at(-1))[0]).toEqual(event);
  expect(defined(wrapper.emitted('update:dirty')).at(-1)).toEqual([false]);
});

it('replaces legacy OR groups and applies a multi-row goal as AND', async () => {
  const event: LiveEvent = { ...createEvent('Goal'), trigger: EVENT_KIND.tiktokLike, matchMode: 'or', filters: [],
    anyOf: [[{ path: 'event.data.count', operator: 'gte', value: '1' }]] };
  const wrapper = mountWithPlugins(EventConditionsSection, { attachTo: document.body, props: { event, gifts: [], viewers: [] } });
  await button(wrapper, 'automations.conditions.templates').trigger('click');
  await nextTick();
  const dialog = new DOMWrapper(defined(document.querySelector<HTMLDialogElement>('dialog[open]')));
  await defined(dialog.findAll('button').find(item => item.attributes('aria-label') === t('automations.conditionPresets.likesGoalglobal'))).trigger('click');
  await nextTick();
  await dialog.get('input').setValue('0');
  const apply = defined(dialog.findAll('button').find(item => item.text() === t('automations.conditions.apply')));
  expect(apply.attributes('disabled')).toBeDefined();
  await dialog.get('input').setValue('150');
  await apply.trigger('click');
  expect(wrapper.emitted('change')?.at(-1)?.[0]).toEqual({
    matchMode: 'and', anyOf: undefined, filters: [
      { path: 'event.data.aggregation.global.previous', operator: 'lt', value: '150' },
      { path: 'event.data.aggregation.global.total', operator: 'gte', value: '150' },
    ],
  });
  expect(event.anyOf).toHaveLength(1);
});

it('discards open template configuration when its trigger or event changes', async () => {
  const event: LiveEvent = { ...createEvent('Goal'), trigger: EVENT_KIND.liveLike };
  const wrapper = mountWithPlugins(EventConditionsSection, { attachTo: document.body, props: { event, gifts: [], viewers: [] } });
  const openGoal = async () => {
    await button(wrapper, 'automations.conditions.templates').trigger('click');
    await nextTick();
    const dialog = new DOMWrapper(defined(document.querySelector<HTMLDialogElement>('dialog[open]')));
    const goal = defined(dialog.findAll('button').find(item =>
      item.attributes('aria-label') === t('automations.conditionPresets.likesGoalglobal')));
    await goal.trigger('click');
    await dialog.get('input').setValue('150');
  };
  await openGoal();
  await wrapper.setProps({ event: { ...event, trigger: EVENT_KIND.liveGift } });
  expect(document.querySelector('dialog[open]')).toBeNull();
  expect(wrapper.emitted('change')).toBeUndefined();
  await button(wrapper, 'automations.conditions.templates').trigger('click');
  await nextTick();
  const giftDialog = new DOMWrapper(defined(document.querySelector<HTMLDialogElement>('dialog[open]')));
  expect(giftDialog.text()).not.toContain(t('automations.conditionPresets.likesGoalglobal'));
  await wrapper.setProps({ event });
  await openGoal();
  await wrapper.setProps({ event: { ...event, id: 'another-event' } });
  expect(document.querySelector('dialog[open]')).toBeNull();
  expect(wrapper.emitted('change')).toBeUndefined();
});

it('does not mark a brand-new event as unsaved until it is edited', async () => {
  const event = createEvent('New event');
  const wrapper = mountWithPlugins(EventEditor, { attachTo: document.body, props: {
    event, baseline: event, isNew: true, actions: [], eventTypes: [], gifts: [], viewers: [], testRuns: [],
  } });
  await nextTick();
  expect(wrapper.text()).not.toContain(t('automations.editor.unsaved'));
  expect(button(wrapper, 'automations.editor.save').attributes('disabled')).toBeUndefined();
  await wrapper.get('input[placeholder="' + t('automations.editor.name') + '"]').setValue('Renamed');
  await nextTick();
  expect(defined(wrapper.emitted('update:dirty')).at(-1)).toEqual([true]);
  expect(wrapper.text()).toContain(t('automations.editor.unsaved'));
});

it('groups dry-run, real fire and custom data behind the flask menu', async () => {
  const { wrapper } = mountEditor();
  await button(wrapper, 'automations.runMenu.label').trigger('click');
  await nextTick();
  // MenuList teleports to body.
  const items = [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')];
  const labels = items.map((item) => item.textContent ?? '');
  expect(labels).toContain(t('automations.runMenu.test'));
  expect(labels).toContain(t('automations.runMenu.fire'));
  expect(labels).toContain(t('automations.runMenu.custom'));
  const dryRun = defined(items.find((item) => item.textContent === t('automations.runMenu.test')));
  dryRun.click();
  await nextTick();
  expect(wrapper.emitted('test')).toHaveLength(1);
});

it('filters the action list without changing selection on save', async () => {
  const { wrapper } = mountEditor();
  await wrapper.get('input[placeholder="' + t('automations.editor.name') + '"]').setValue('Renamed');
  const search = wrapper.get<HTMLInputElement>('input[type="search"]');
  await search.setValue('second');
  expect(wrapper.findAll('[data-action-id]').map((row) => row.attributes('data-action-id'))).toEqual(['second']);
  await button(wrapper, 'automations.editor.save').trigger('click');
  expect(defined(defined(wrapper.emitted<[LiveEvent]>('save'))[0])[0].actionIds).toEqual(['first', 'second']);
  await search.setValue('nothing matches');
  expect(wrapper.findAll('[data-action-id]')).toHaveLength(0);
  expect(wrapper.text()).toContain(t('automations.event.noMatchingActions'));
});

it('keeps the enable switch in the General section header and mutes an inactive editor', async () => {
  const event: LiveEvent = { ...createEvent('Original'), enabled: true, trigger: EVENT_KIND.liveChat };
  const wrapper = mountWithPlugins(EventEditor, { attachTo: document.body, props: {
    event, baseline: event, actions: [], eventTypes: [], gifts: [], viewers: [], testRuns: [],
  } });
  const input = wrapper.get<HTMLInputElement>('input[role="switch"]');
  expect(input.element.closest('.base-section__actions')).not.toBeNull();
  expect(input.element.closest('.base-section__header')?.textContent).toContain(t('automations.event.general'));
  expect(wrapper.get('.event-editor__columns').classes()).not.toContain('event-editor__columns--inactive');
  await input.setValue(false);
  expect(wrapper.text()).toContain(t('automations.editor.disabled'));
  expect(wrapper.get('.event-editor__columns').classes()).toContain('event-editor__columns--inactive');
});

it('removes a condition through the row action menu', async () => {
  const filters: EventFilter[] = [
    { path: 'event.data.text', operator: 'starts-with', value: '!play' },
    { path: 'event.data.text', operator: 'contains', value: 'vip' },
  ];
  const event: LiveEvent = { ...createEvent('Original'), enabled: true, trigger: EVENT_KIND.liveChat, filters };
  const wrapper = mountWithPlugins(EventEditor, { attachTo: document.body, props: {
    event, baseline: event, actions: [], eventTypes: [], gifts: [], viewers: [], testRuns: [],
  } });
  await button(wrapper, 'automations.conditions.actions').trigger('click');
  await nextTick();
  // MenuList teleports to body.
  const items = [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')]
    .filter((item) => item.textContent === t('automations.conditions.remove'));
  expect(items).toHaveLength(1);
  defined(items[0]).click();
  await nextTick();
  const changed = defined(defined(wrapper.emitted<[LiveEvent]>('change')).at(-1))[0];
  expect(changed.filters).toEqual([filters[1]]);
});

it('edits capture aliases in their own tab', async () => {
  const filters: EventFilter[] = [
    { path: 'event.data.text', operator: 'starts-with', value: '!play' },
    { path: 'event.data.text', operator: 'starts-with', value: '/play' },
  ];
  const event: LiveEvent = { ...createEvent('Original'), enabled: true, trigger: EVENT_KIND.liveChat, filters };
  const wrapper = mountWithPlugins(EventEditor, { attachTo: document.body, props: {
    event, baseline: event, actions: [], eventTypes: [], gifts: [], viewers: [], testRuns: [],
  } });
  const aliasLabel = t('automations.conditions.alias');
  const aliasInputs = () => wrapper.findAll('input').filter((item) => item.attributes('aria-label') === aliasLabel);
  expect(aliasInputs()).toHaveLength(0);
  const capturesToggle = defined(wrapper.findAll('button')
    .find((item) => item.attributes('aria-label') === t('automations.conditions.captures')));
  await capturesToggle.trigger('click');
  await nextTick();
  expect(aliasInputs()).toHaveLength(2);
  expect(wrapper.text()).toContain('1. event.data.text');
  const writeText = vi.fn();
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
  await defined(aliasInputs()[0]).setValue('commandPrefix');
  const changed = defined(defined(wrapper.emitted<[LiveEvent]>('change')).at(-1))[0];
  expect(changed.filters[0]?.as).toBe('commandPrefix');
  await defined(wrapper.findAll('button')
    .find((item) => item.attributes('aria-label') === t('common.copy')))
    .trigger('click');
  expect(writeText).toHaveBeenCalledWith('{{ match.commandPrefix }}');
});

it('falls back to execCommand when the clipboard API rejects', async () => {
  const writeText = vi.fn().mockRejectedValue(new Error('denied'));
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
  const execCommand = vi.fn().mockReturnValue(true);
  Object.defineProperty(document, 'execCommand', { value: execCommand, configurable: true });
  const event: LiveEvent = {
    ...createEvent('Original'),
    enabled: true,
    trigger: EVENT_KIND.liveChat,
    filters: [{ path: 'event.data.text', operator: 'starts-with', value: '!play', as: 'prefix' }],
  };
  const wrapper = mountWithPlugins(EventEditor, { attachTo: document.body, props: {
    event, baseline: event, actions: [], eventTypes: [], gifts: [], viewers: [], testRuns: [],
  } });
  await defined(wrapper.findAll('button')
    .find((item) => item.attributes('aria-label') === t('automations.conditions.captures')))
    .trigger('click');
  await nextTick();
  await defined(wrapper.findAll('button')
    .find((item) => item.attributes('aria-label') === t('common.copy')))
    .trigger('click');
  expect(execCommand).toHaveBeenCalledWith('copy');
  await nextTick();
  expect(wrapper.findAll('button').some(
    (item) => item.attributes('aria-label') === t('common.copied'),
  )).toBe(true);
});

it('keeps matching native samples in a generic rule and excludes other events and triggers', () => {
  const event = createEvent('Generic gift');
  const eventId = event.id;
  const eventName = EVENT_KIND.liveGift;
  const testRuns = [
    behaviorRun({ id: 'native', eventId, eventName, eventData: { count: 3 } }),
    behaviorRun({ id: 'unrelated', eventId: 'another', eventName, eventData: { count: 4 } }),
    behaviorRun({ id: 'old', eventId, eventName: EVENT_KIND.liveChat, eventData: { text: 'old' } }),
  ];
  const wrapper = mountWithPlugins(EventEditor, { props: {
    event, baseline: event, actions: [], eventTypes: [], gifts: [], viewers: [], testRuns,
  } });
  expect(wrapper.getComponent(EventConditionsSection).props('samples')).toEqual([{ count: 3 }]);
});

const provider: EventFilter = { path: 'event.platform', operator: 'eq', value: TIKTOK_PROVIDER_ID };
const comment: EventFilter = { path: 'event.data.comment', operator: 'eq', value: 'hello' };

function mountScoped(record: Partial<LiveEvent>) {
  const event = { ...createEvent('Scoped'), trigger: EVENT_KIND.liveChat, ...record };
  const wrapper = mountWithPlugins(EventEditor, { attachTo: document.body, props: {
    event, baseline: event, actions: [], eventTypes: [], gifts: [], viewers: [], testRuns: [],
  } });
  const changed = () => defined(wrapper.emitted<[LiveEvent]>('change')?.at(-1))[0];
  return { event, wrapper, changed };
}

it('keeps the mandatory provider outside an edited OR list', async () => {
  const { wrapper, changed } = mountScoped({
    filters: [comment, { ...comment, value: 'second' }], matchMode: 'or', anyOf: [[provider]],
  });
  await wrapper.get('.condition-builder__value input').setValue('edited');
  const draft = changed();
  expect(draft.anyOf).toEqual([[provider]]);
  expect(draft.matchMode).toBe('or');
  const data = { comment: 'edited' };
  expect(recordOutcome(draft, { data, platform: TIKTOK_PROVIDER_ID }).matched).toBe(true);
  expect(recordOutcome(draft, { data, platform: 'other' }).matched).toBe(false);
  expect(recordOutcome(draft, { data }).matched).toBe(false);
});

it('retains the surviving group capture order when the first scoped alternative is removed', async () => {
  const first = [provider, { ...comment, value: 'first' }];
  const second = [comment, provider];
  const { wrapper, changed } = mountScoped({ filters: [], anyOf: [first, second] });
  const groups = wrapper.findAllComponents(ConditionsEditor).filter(editor => editor.props('group'));
  defined(groups[0]).vm.$emit('change', { filters: [], matchMode: 'and' });
  await nextTick();
  expect(changed().anyOf).toEqual([second]);
});

it('preserves every alternative and capture when editing one scoped group', async () => {
  const { wrapper, changed, event } = mountScoped({
    filters: [comment],
    anyOf: [
      [{ ...comment, operator: 'starts-with', value: 'h', as: 'command' }, provider],
      [{ ...comment, values: ['abc', 'xyz'], quantifier: 'all' }, provider],
    ],
  });
  await defined(wrapper.findAll('.condition-builder__value input')[1]).setValue('he');
  const draft = changed();
  expect(draft.filters).toEqual([comment]);
  expect(draft.anyOf).toEqual([
    [{ ...comment, operator: 'starts-with', value: 'he', as: 'command' }, provider],
    event.anyOf?.[1],
  ]);
  expect(recordOutcome(draft, { data: { comment: 'hello' }, platform: 'other' }).matched).toBe(false);
  expect(wrapper.emitted('save')).toBeUndefined();
});
