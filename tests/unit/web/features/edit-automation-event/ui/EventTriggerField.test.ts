import { enableAutoUnmount, flushPromises } from '@vue/test-utils';
import { afterEach, expect, it } from 'vitest';
import { TIKTOK_PROVIDER_ID } from '@automation/live-topics.ts';
import type { EventFilter, LiveAction, LiveEvent } from '@automation/behavior/types.ts';
import { createEvent } from '@/entities/automation/lib/automation-records.ts';
import { editableConditions, keepLiveScope, liveRuleScope } from '@/entities/automation/lib/live-rule-scope.ts';
import { mountWithPlugins } from '@/shared/lib/testing/mount.ts';
import { createFakeControlClient, storePlugins } from '@/shared/lib/testing/fake-control-client.ts';
import BaseConfirmDialog from '@/shared/ui/dialog/BaseConfirmDialog.vue';
import BaseSearchSelect from '@/shared/ui/search-select/BaseSearchSelect.vue';
import { i18n } from '@/shared/i18n/i18n.ts';
import EventTriggerField from '@/features/edit-automation-event/ui/EventTriggerField.vue';
import { ACTION_TYPE, EVENT_KIND, RPC } from '@tests/shared/index.ts';

enableAutoUnmount(afterEach);
const provider: EventFilter = { path: 'event.platform', operator: 'eq', value: TIKTOK_PROVIDER_ID };
const chat: EventFilter = { path: 'event.data.comment', operator: 'eq', value: 'hello' };
const event: LiveEvent = { ...createEvent('Old'), trigger: EVENT_KIND.tiktokChat, filters: [chat], actionIds: ['b', 'a'] };
const actions: LiveAction[] = ['a', 'b'].map(id => ({
  schemaVersion: 2, id, name: id, enabled: false, typeId: ACTION_TYPE.coreLog, config: { message: id },
}));
const migrated = { ...event, trigger: EVENT_KIND.liveChat, filters: [chat, provider] };
const response = { version: 1, entries: [{ event: migrated, actions }], statuses: ['canonical-tiktok-scoped'] };

function setup(reply: () => unknown) {
  const { client, calls } = createFakeControlClient(reply);
  const wrapper = mountWithPlugins(EventTriggerField, {
    global: { plugins: storePlugins(client) },
    props: { id: 'trigger', event, actions, eventTypes: [] },
  });
  const review = () => wrapper.get('.event-editor__provider button').trigger('click');
  return { calls, wrapper, review };
}

it('asks for a scoped draft with the linked actions in execution order and never saves it', async () => {
  const { wrapper, calls, review } = setup(() => response);
  await review();
  await flushPromises();
  expect(calls).toEqual([{
    method: RPC.automationLibraryPreviewLiveImport,
    params: { version: 1, entries: [{ event, actions: [...actions].reverse() }] },
  }]);
  expect(wrapper.emitted('change')).toEqual([[{ trigger: EVENT_KIND.liveChat, filters: [chat, provider], anyOf: undefined }]]);
  expect(event.trigger).toBe(EVENT_KIND.tiktokChat);
});

it.each([
  { reason: 'ambiguous', reply: () => ({ version: 1, entries: [{ event, actions }], statuses: ['legacy-review-required'] }) },
  { reason: 'missing provider guard', reply: () => ({ ...response, entries: [{ event: { ...migrated, filters: [] } }] }) },
  { reason: 'unavailable host', reply: () => { throw new Error('Offline'); } },
])('keeps the original for $reason', async ({ reply }) => {
  const { wrapper, review } = setup(reply);
  await review();
  await flushPromises();
  expect(wrapper.emitted('change')).toBeUndefined();
  expect(wrapper.text()).toContain(i18n.global.t('automations.event.retained'));
});

it('discards the conversion if the draft changed while the host was checking it', async () => {
  const pending = Promise.withResolvers<typeof response>();
  const { wrapper, review } = setup(() => pending.promise);
  await review();
  await wrapper.setProps({ event: { ...event, filters: [] } });
  pending.resolve(response);
  await flushPromises();
  expect(wrapper.emitted('change')).toBeUndefined();
});

it('only treats a mandatory provider check as a scope', () => {
  expect(liveRuleScope({ ...migrated, matchMode: 'or' })).toBeUndefined();
  expect(liveRuleScope({ ...migrated, filters: [], anyOf: [[provider], [chat]] })).toBeUndefined();
  expect(liveRuleScope({ ...migrated, filters: [{ ...provider, values: ['other'] }] })).toBeUndefined();
  expect(editableConditions(migrated).filters).toEqual([chat]);
});

it('preserves positions when editing a scoped root or individual AND groups', () => {
  const message = { ...chat, as: 'message' };
  const root = { ...migrated, filters: [provider, chat], anyOf: [[message]] };
  expect(liveRuleScope(root)).toBe('main');
  expect(editableConditions(root).filters).toEqual([chat]);
  expect(keepLiveScope(root, { filters: [message], anyOf: root.anyOf }).filters).toEqual([provider, message]);
  const grouped = { ...migrated, filters: [], anyOf: [[provider, message], [chat, provider, message]] };
  expect(liveRuleScope(grouped)).toBe('group');
  const editable = editableConditions(grouped);
  expect(editable.anyOf).toEqual([[message], [chat, message]]);
  expect(keepLiveScope(grouped, editable).anyOf).toEqual(grouped.anyOf);
  expect(liveRuleScope({ ...root, filters: [provider, chat, provider] })).toBeUndefined();
});

it('retains the last safe conditions if switching to OR would push a guard past the group limit', () => {
  const full = Array.from({ length: 12 }, () => chat);
  const root = { ...migrated, filters: [provider, chat], anyOf: [full] };
  const result = keepLiveScope(root, { filters: [chat], matchMode: 'or', anyOf: [full] });
  expect(result).toEqual({ filters: root.filters, matchMode: root.matchMode, anyOf: root.anyOf });
});

it('keeps the provider mandatory through presets, OR edits and a full row list', () => {
  const filters = Array.from({ length: 12 }, () => chat);
  expect(keepLiveScope(migrated, { filters })).toEqual({ filters, anyOf: [[provider]] });
  const next = { matchMode: 'or' as const, filters: [chat, chat] };
  expect(keepLiveScope(migrated, next)).toEqual({ ...next, anyOf: [[provider]] });
  expect(keepLiveScope(migrated, { filters: [] })).toEqual({ filters: [provider] });
});

it.each([
  { label: 'legacy', record: event, filters: [chat], anyOf: undefined },
  { label: 'main', record: migrated, filters: [chat], anyOf: undefined },
  {
    label: 'grouped',
    record: { ...migrated, filters: [], anyOf: [[chat, provider]] },
    filters: [],
    anyOf: [[chat]],
  },
])('confirms leaving a $label LIVE restriction before changing to a hotkey', async ({ record, filters, anyOf }) => {
  const { wrapper, calls } = setup(() => response);
  await wrapper.setProps({ event: record });
  const field = wrapper.getComponent(BaseSearchSelect);
  const select = async () => {
    field.vm.$emit('update:modelValue', EVENT_KIND.hotkeyPressed);
    await flushPromises();
  };

  // Canceling keeps both the trigger and the provider restriction.
  await select();
  const dialog = wrapper.getComponent(BaseConfirmDialog);
  expect(dialog.props('open')).toBe(true);
  expect(dialog.props('message')).toContain(EVENT_KIND.hotkeyPressed);
  expect(wrapper.emitted('change')).toBeUndefined();
  dialog.vm.$emit('update:open', false);
  await flushPromises();
  expect(wrapper.emitted('change')).toBeUndefined();

  // Confirmation changes the draft only. Payload conditions keep their group.
  await select();
  dialog.vm.$emit('confirm');
  expect(wrapper.emitted('change')).toEqual([[
    { filters, anyOf, matchMode: event.matchMode, trigger: EVENT_KIND.hotkeyPressed },
  ]]);
  expect(calls).toHaveLength(0);
});

it('keeps the provider when switching between canonical LIVE events', async () => {
  const { wrapper } = setup(() => response);
  await wrapper.setProps({ event: migrated });
  wrapper.getComponent(BaseSearchSelect).vm.$emit('update:modelValue', EVENT_KIND.liveGift);
  await flushPromises();
  expect(wrapper.emitted('change')).toEqual([[{ trigger: EVENT_KIND.liveGift }]]);
  expect(wrapper.getComponent(BaseConfirmDialog).props('open')).toBe(false);
});
