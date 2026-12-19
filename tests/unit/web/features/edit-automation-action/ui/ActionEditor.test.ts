import type { MediaSelectionHandler, OpenMediaPicker } from '../../../../../../src/shared/messages.ts';
import { translator } from '@/shared/i18n/test-message.ts';
import { enableAutoUnmount, flushPromises } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LiveAction } from '../../../../../../src/automation/behavior/types.ts';
import { mountWithPlugins } from '@/shared/lib/testing/mount.ts';
import { actionType, text } from '../../../../support/automation.ts';
import ActionEditor from '../../../../../../src/web/features/edit-automation-action/ui/ActionEditor.vue';
import { defined } from '../../../../../shared/index.ts';

const t = translator();

enableAutoUnmount(afterEach);

beforeEach(() => {
  localStorage.clear();
});

const optionType = actionType({
  id: 'test.hazard',
  title: text('Spawn hazard'),
  description: text('Spawns a hazard.'),
  tag: 'hazard',
  configSchema: { type: 'object', properties: {} },
  uiHints: { fields: { hazard: { optionsFrom: 'host.gifts' } } },
});

const action: LiveAction = {
  schemaVersion: 2,
  id: 'a1',
  name: 'Invoke tumbleweed',
  enabled: true,
  typeId: 'test.hazard',
  config: {},
};

function mountEditor(optionErrors: Record<string, string>) {
  return mountWithPlugins(ActionEditor, {
    attachTo: document.body,
    props: {
      action,
      actionTypes: [optionType],
      testRuns: [],
      globals: {},
      actionOptions: {},
      actionOptionErrors: optionErrors,
    },
  });
}

const emptyTextType = actionType({
  id: 'plugin.search-play',
  title: text('Search and play'),
  description: text('Searches and plays a match.'),
  tag: 'music',
  source: { kind: 'plugin', pluginId: 'plugin' },
  fields: [
    { key: 'text', label: text('Search text'), kind: 'text', value: '', template: true, placeholder: 'Daft Punk' },
  ],
});

it('blocks saving and testing stale config, and resets an uncommitted JSON field on discard', async () => {
  const wrapper = mountEditor({});
  const configSchema = { properties: { options: { type: 'object' } } };
  await wrapper.setProps({ actionTypes: [{ ...optionType, configSchema }] });
  const save = wrapper.get(`button[aria-label="${t('automations.editor.save')}"]`);
  const test = wrapper.get(`button[aria-label="${t('automations.editor.test')}"]`);
  const discard = wrapper.get(`button[aria-label="${t('automations.editor.discard')}"]`);
  const initial = wrapper.get<HTMLTextAreaElement>('textarea').element.value;
  await wrapper.get('textarea').setValue('{');
  expect(wrapper.emitted('change')).toBeUndefined();
  expect(wrapper.emitted('update:dirty')?.at(-1)).toEqual([true]);
  expect(discard.attributes('disabled')).toBeUndefined();
  await discard.trigger('click');
  expect(wrapper.get<HTMLTextAreaElement>('textarea').element.value).toBe(initial);
  expect(wrapper.emitted('draftInvalid')).toEqual([[true], [false]]);
  expect(wrapper.emitted('update:dirty')?.at(-1)).toEqual([false]);

  await wrapper.get('textarea').setValue('{"size":1}');
  await wrapper.get('textarea').setValue('{');
  expect(save.attributes('disabled')).toBeDefined();
  expect(test.attributes('disabled')).toBeDefined();
  expect(wrapper.get(`button[aria-label="${t('automations.conflict.compare')}"]`).attributes('disabled')).toBeDefined();
  await save.trigger('click');
  await test.trigger('click');
  expect(wrapper.emitted('save')).toBeUndefined();
  expect(wrapper.emitted('test')).toBeUndefined();
  await wrapper.get('textarea').setValue('{"size":2}');
  await save.trigger('click');
  expect(wrapper.emitted('save')).toEqual([[{ ...action, config: { options: { size: 2 } } }]]);
});

it('renders an empty default for a templated text field as empty, not "true"', async () => {
  const wrapper = mountWithPlugins(ActionEditor, {
    attachTo: document.body,
    props: {
      action: { schemaVersion: 2, id: 'a2', name: 'Search and play', enabled: true, typeId: 'plugin.search-play', config: { text: '', kind: 'song' } },
      actionTypes: [emptyTextType],
      testRuns: [],
      globals: {},
      actionOptions: {},
      actionOptionErrors: {},
    },
  });
  await flushPromises();
  const input = wrapper.findAll<HTMLInputElement>('input').find((el) => el.element.placeholder === 'Daft Punk');
  expect(defined(input).element.value).toBe('');
});

it('keeps the enable switch in the General section header and mutes an inactive action', async () => {
  const wrapper = mountEditor({});
  const input = wrapper.get<HTMLInputElement>('input[role="switch"]');
  expect(input.element.closest('.base-section__actions')).not.toBeNull();
  expect(input.element.closest('.base-section__header')?.textContent).toContain(t('automations.event.general'));
  expect(wrapper.get('.action-editor__columns').classes()).not.toContain('action-editor__columns--inactive');
  await input.setValue(false);
  expect(wrapper.text()).toContain(t('automations.editor.disabled'));
  expect(wrapper.get('.action-editor__columns').classes()).toContain('action-editor__columns--inactive');
});

describe('ActionEditor option errors', () => {
  it('shows one compact row without an inline details section', async () => {
    const wrapper = mountEditor({ 'host.gifts': 'HTTP request failed' });
    await flushPromises();
    expect(wrapper.find('.base-alert__title').text()).toBe(t('automations.action.optionsFailed').trim());
    expect(wrapper.find('.base-alert').classes()).toContain('base-alert--compact');
    expect(wrapper.find('.base-disclosure').exists()).toBe(false);
  });

  it('reveals the raw messages on hover', async () => {
    const wrapper = mountEditor({ 'host.gifts': 'HTTP request failed' });
    await flushPromises();
    vi.useFakeTimers();
    try {
      const alert = wrapper.get('.base-alert');
      alert.element.dispatchEvent(new Event('focusin', { bubbles: true }));
      vi.advanceTimersByTime(600);
      expect(document.getElementById('app-tooltip')?.textContent).toBe('HTTP request failed');
    } finally {
      vi.useRealTimers();
    }
  });
});

const clip = {
  type: 'file',
  file: { referenceVersion: 1, path: '/audio/sample.wav', directory: '/audio', name: 'sample.wav', extension: 'wav', sizeBytes: 40 },
} as const;

async function mountMediaEditor() {
  const wrapper = mountEditor({});
  const replies: MediaSelectionHandler[] = [];
  const onChange = vi.fn();
  const openMediaPicker: OpenMediaPicker = (_, reply) => {
    replies.push(reply);
  };
  const mediaType = actionType({
    id: action.typeId,
    configSchema: { properties: { file: { type: 'string' } } },
    uiHints: { fields: { file: { kind: 'media', mediaKind: 'audio' } } },
  });
  await wrapper.setProps({ actionTypes: [mediaType], openMediaPicker, onChange });
  async function pick() {
    await wrapper.get('.schema-control__media button').trigger('click');
    return defined(replies.at(-1));
  }
  return { wrapper, pick, onChange };
}

it('accepts the latest media reply only once on the current action', async () => {
  const { wrapper, pick } = await mountMediaEditor();
  const previous = await pick();
  const current = await pick();
  previous(clip);
  expect(wrapper.emitted('change')).toBeUndefined();
  current(clip);
  current(null, 'Late error');
  await flushPromises();
  expect(wrapper.emitted('change')).toEqual([[{ ...action, config: { file: clip.file } }]]);
  expect(wrapper.text()).not.toContain('Late error');
});

it('drops deferred replies after a different action with the same file value replaces the draft or the editor closes', async () => {
  const { wrapper, pick, onChange } = await mountMediaEditor();
  const first = await pick();
  const replacement = { ...action, id: 'replacement' };
  await wrapper.setProps({ action: replacement });
  first(clip);
  await flushPromises();
  expect(wrapper.emitted('change')).toEqual([[replacement]]);
  const second = await pick();
  wrapper.unmount();
  second(clip);
  expect(onChange.mock.calls).toEqual([[replacement]]);
});
