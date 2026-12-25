import { translator } from '@/shared/i18n/test-message.ts';
import { afterEach, expect, test, vi } from 'vitest';
import { enableAutoUnmount, flushPromises } from '@vue/test-utils';
import { mountWithPlugins } from '@/shared/lib/testing/mount.ts';
import BaseComboBox from '@/shared/ui/combo-box/BaseComboBox.vue';
import DiagnosticsLog from '@/shared/diagnostics/DiagnosticsLog.vue';
import { diagnosticLog, diagnosticView } from '@/shared/diagnostics/log.ts';
import { ACCOUNT_STATE, defined } from '@tests/shared/index.ts';

const t = translator();
enableAutoUnmount(afterEach);
afterEach(() => {
  diagnosticLog.clear();
  diagnosticView.source.value = '';
  diagnosticView.entityId.value = '';
  diagnosticView.selectedId.value = '';
  vi.restoreAllMocks();
});
test('shows the contextual entry once, including an older selection beyond the recent page', () => {
  const first = diagnosticLog.record({
    source: 'plugins',
    entityId: 'game',
    level: 'error',
    code: 'test.error',
    message: 'selected failure',
    details: 'safe technical details',
  });
  for (let i = 0; i < 105; i++) diagnosticLog.record({ source: 'plugins', entityId: 'game', level: 'info', code: 'info', message: `message ${i}` });
  diagnosticView.selectedId.value = first.id;
  const wrapper = mountWithPlugins(DiagnosticsLog);
  expect(wrapper.findAll('.log-viewer__message').filter(row => row.text() === 'selected failure')).toHaveLength(1);
  expect(wrapper.get('.log-viewer__details').text()).toContain('safe technical details');
  expect(wrapper.get('.log-viewer__row[aria-expanded="true"]').attributes('aria-expanded')).toBe('true');
});
test('changing source clears entity context so filters do not hide unrelated sources', async () => {
  diagnosticLog.record({ source: 'plugins', entityId: 'game', level: 'error', code: 'failed', message: 'plugin failure' });
  diagnosticLog.record({ source: 'sync', level: 'error', code: 'failed', message: 'sync failure' });
  diagnosticView.source.value = 'plugins';
  diagnosticView.entityId.value = 'game';
  const wrapper = mountWithPlugins(DiagnosticsLog);
  defined(wrapper.findAllComponents(BaseComboBox)[0]).vm.$emit('update:modelValue', 'sync');
  await flushPromises();
  expect(diagnosticView.entityId.value).toBe('');
  expect(wrapper.findAll('.log-viewer__message').map(row => row.text())).toEqual(['sync failure']);
});
test('copies redacted selected details and clearing history preserves domain-independent empty state', async () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  vi.spyOn(navigator.clipboard, 'writeText').mockImplementation(writeText);
  const entry = diagnosticLog.record({
    source: 'plugins',
    entityId: 'game',
    level: 'error',
    code: 'failed',
    message: 'password=private-secret',
    details: 'token=another-secret',
  });
  diagnosticView.selectedId.value = entry.id;
  const wrapper = mountWithPlugins(DiagnosticsLog);
  await defined(wrapper.findAll('button').find(button => button.text() === t('diagnostics.copyEntry'))).trigger('click');
  expect(writeText).toHaveBeenCalledOnce();
  expect(defined(writeText.mock.calls[0])[0]).not.toContain('private-secret');
  expect(defined(writeText.mock.calls[0])[0]).not.toContain('another-secret');
  await wrapper.get('button[aria-label="Clear history"]').trigger('click');
  expect(wrapper.text()).toContain(t('diagnostics.emptyHistory'));
});

test('filters collapse without losing state and copy scopes stay distinct', async () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  vi.spyOn(navigator.clipboard, 'writeText').mockImplementation(writeText);
  diagnosticLog.record({ source: 'plugins', level: 'error', code: 'one', message: 'plugin failure' });
  diagnosticLog.record({ source: 'sync', level: 'info', code: 'two', message: 'sync complete' });
  const wrapper = mountWithPlugins(DiagnosticsLog, { attachTo: document.body });
  const toggle = wrapper.get('.logs__filter-button');
  expect(toggle.attributes('aria-expanded')).toBe('false');
  await toggle.trigger('click');
  defined(wrapper.findAllComponents(BaseComboBox)[0]).vm.$emit('update:modelValue', 'plugins');
  await flushPromises();
  await wrapper.get('button[aria-label="Copy filtered"]').trigger('click');
  expect(writeText.mock.calls.at(-1)?.[0]).toContain('plugin failure');
  expect(writeText.mock.calls.at(-1)?.[0]).not.toContain('sync complete');
  await defined(wrapper.findAll('button').find(button => button.text() === t('diagnostics.copyAll'))).trigger('click');
  expect(writeText.mock.calls.at(-1)?.[0]).toContain('sync complete');
  await wrapper.get('.logs__filters').trigger('keydown', { key: 'Escape' });
  expect(toggle.attributes('aria-expanded')).toBe('false');
  expect(document.activeElement).toBe(toggle.element);
  expect(wrapper.get('.logs__chip').text()).toContain('Plugins');
  expect(wrapper.findAll('.log-viewer__message')).toHaveLength(1);
  await wrapper.get('.logs__chip').trigger('click');
  expect(wrapper.findAll('.log-viewer__message')).toHaveLength(2);
});
test('does not repeat identical details but preserves the full export text', async () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  vi.spyOn(navigator.clipboard, 'writeText').mockImplementation(writeText);
  const entry = diagnosticLog.record({ source: 'updates', level: 'info', code: 'unavailable', message: 'Not supported', details: 'Not supported' });
  diagnosticView.selectedId.value = entry.id;
  const wrapper = mountWithPlugins(DiagnosticsLog);
  expect(wrapper.find('pre').exists()).toBe(false);
  await defined(wrapper.findAll('button').find(button => button.text() === t('diagnostics.copyEntry'))).trigger('click');
  expect(writeText.mock.calls[0]?.[0]).toContain('Not supported');
});
test('renders structured properties and a raw JSON view for the selected entry', async () => {
  const entry = diagnosticLog.record({
    source: 'account',
    level: 'info',
    code: 'account.status',
    message: 'Cloud diagnostics',
    fields: [{ label: 'State', value: ACCOUNT_STATE.signedIn }],
  });
  diagnosticView.selectedId.value = entry.id;
  const wrapper = mountWithPlugins(DiagnosticsLog);
  expect(wrapper.get('.logs__fields').text()).toContain(ACCOUNT_STATE.signedIn);
  await wrapper.get('input[type=search]').setValue(ACCOUNT_STATE.signedIn);
  expect(wrapper.get('.log-viewer__message').text()).toBe('Cloud diagnostics');
  await defined(wrapper.findAll('button').find(button => button.text() === t('diagnostics.showRaw'))).trigger('click');
  expect(wrapper.get('.logs__raw').text()).toContain('account.status');
  expect(wrapper.find(`.logs__raw button[aria-label="${t('jsonView.copy')}"]`).exists()).toBe(false);
});

test('level counts act as quick filters', async () => {
  diagnosticLog.record({ source: 'account', level: 'error', code: 'bad', message: 'cloud failure' });
  diagnosticLog.record({ source: 'sync', level: 'info', code: 'ok', message: 'sync complete' });
  const wrapper = mountWithPlugins(DiagnosticsLog);
  const errors = wrapper.get('.logs__level--error');
  expect(errors.text()).toContain('1');
  await errors.trigger('click');
  expect(wrapper.findAll('.log-viewer__message').map(row => row.text())).toEqual(['cloud failure']);
  expect(wrapper.get('.logs__level--info').text()).toContain('1');
});

test('keeps clipboard fallback redacted when clipboard access fails', async () => {
  vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('unavailable'));
  diagnosticLog.record({ source: 'account', level: 'error', code: 'failed', message: 'password=private-secret' });
  const wrapper = mountWithPlugins(DiagnosticsLog);
  await wrapper.get('button[aria-label="Copy all"]').trigger('click');
  expect(wrapper.get<HTMLTextAreaElement>('textarea').element.value).not.toContain('private-secret');
  expect(wrapper.get('[role=status]').text()).toContain('Clipboard unavailable');
  diagnosticLog.record({ source: 'sync', level: 'info', code: 'new', message: 'Later event' });
  await flushPromises();
  expect(wrapper.get<HTMLTextAreaElement>('textarea').element.value).not.toContain('Later event');
  await wrapper.get('input[type=search]').setValue('Later');
  expect(wrapper.find('textarea').exists()).toBe(false);
});

test('offers only one visible reset when a selected entry is filtered out', async () => {
  const entry = diagnosticLog.record({ source: 'updates', level: 'info', code: 'unavailable', message: 'Unavailable' });
  diagnosticView.selectedId.value = entry.id;
  const wrapper = mountWithPlugins(DiagnosticsLog, { attachTo: document.body });
  await wrapper.get('input[type=search]').setValue('unmatched');
  const resets = () => wrapper.findAll('button').filter(button => button.text() === t('diagnostics.resetFilters') && button.isVisible());
  expect(resets()).toHaveLength(1);
  await wrapper.get('.logs__filter-button').trigger('click');
  expect(resets()).toHaveLength(1);
});

test('does not restore a pending clipboard fallback after history was cleared', async () => {
  const pending = Promise.withResolvers<void>();
  vi.spyOn(navigator.clipboard, 'writeText').mockReturnValue(pending.promise);
  diagnosticLog.record({ source: 'account', level: 'error', code: 'failed', message: 'Previous session' });
  const wrapper = mountWithPlugins(DiagnosticsLog);
  await wrapper.get('button[aria-label="Copy all"]').trigger('click');
  diagnosticLog.clear();
  pending.reject(new Error('unavailable'));
  await flushPromises();
  expect(wrapper.find('textarea').exists()).toBe(false);
  expect(wrapper.text()).not.toContain('Previous session');
});

test('exposes severity toggles as pressed buttons and can remove the selected severity chip', async () => {
  diagnosticLog.record({ source: 'plugins', level: 'error', code: 'one', message: 'plugin failure' });
  diagnosticLog.record({ source: 'sync', level: 'info', code: 'two', message: 'sync complete' });
  const wrapper = mountWithPlugins(DiagnosticsLog);
  const error = wrapper.get('button.logs__level--error');
  expect(error.attributes('aria-pressed')).toBe('false');
  await error.trigger('click');
  expect(error.attributes('aria-pressed')).toBe('true');
  expect(wrapper.findAll('.log-viewer__message').map(row => row.text())).toEqual(['plugin failure']);
  await wrapper.get('button.logs__chip').trigger('click');
  expect(error.attributes('aria-pressed')).toBe('false');
  expect(wrapper.findAll('.log-viewer__message')).toHaveLength(2);
});

test('combines repeat and detail filters and remembers only display preferences', async () => {
  const entry = { source: 'plugins', level: 'error', code: 'test.error', message: 'failure' } as const;
  diagnosticLog.record(entry);
  diagnosticLog.record(entry);
  diagnosticLog.record({ ...entry, message: 'single', details: 'context' });
  const wrapper = mountWithPlugins(DiagnosticsLog);
  await wrapper.get('.logs__filter-button').trigger('click');
  await wrapper.get('[data-test="logs-showTime"]').setValue(false);
  await wrapper.get('[data-test="logs-repeated"]').setValue(true);
  expect(wrapper.findAll('.log-viewer__message')).toHaveLength(1);
  expect(wrapper.get('.log-viewer__message').text()).toBe(entry.message);
  await wrapper.get('[data-test="logs-details"]').setValue(true);
  expect(wrapper.find('.log-viewer__message').exists()).toBe(false);
  wrapper.unmount();

  const reopened = mountWithPlugins(DiagnosticsLog);
  expect(reopened.get('.logs').classes()).toContain('logs--hide-time');
  expect(reopened.findAll('.log-viewer__message')).toHaveLength(2);
  await reopened.get('.logs__filter-button').trigger('click');
  await reopened.get('[data-test="logs-showTime"]').setValue(true);
});
