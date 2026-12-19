import { translator } from '@/shared/i18n/test-message.ts';
import { mountWithPlugins } from '@/shared/lib/testing/mount.ts';
import { enableAutoUnmount } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import type { BehaviorRun } from '../../../../../../src/automation/behavior/types.ts';
import RunEventDataView from '../../../../../../src/web/entities/automation/ui/RunEventDataView.vue';

const t = translator();

enableAutoUnmount(afterEach);

function run(id: string, comment?: string): BehaviorRun {
  return {
    id,
    at: 1,
    status: 'ok',
    actionName: 'Sonora: Search and play',
    summary: 'ok',
    durationMs: 1,
    test: true,
    logs: [],
    ...(comment === undefined ? {} : { eventData: { comment } }),
  };
}

describe('RunEventDataView', () => {
  it('shows the selected payload inline and navigates between runs', async () => {
    const runs = [run('a', '!play one'), run('b', '!play two')];
    const wrapper = mountWithPlugins(RunEventDataView, { props: { runs, index: 0 } });
    expect(wrapper.get('pre').text()).toContain('!play one');
    expect(wrapper.get('.record-inspector__position').text()).toBe('1 / 2');
    await wrapper
      .get(`button[aria-label="${t('automations.eventData.next')}"]`)
      .trigger('click');
    expect(wrapper.emitted('navigate')?.[0]).toEqual([1]);
  });

  it('labels the source, starts compact and can display the complete payload', async () => {
    const record: BehaviorRun = {
      ...run('a'),
      eventSource: 'sample',
      eventData: { text: 'message', emotes: [], nested: { skip: null, enabled: false } },
    };
    const wrapper = mountWithPlugins(RunEventDataView, { props: { runs: [record], index: 0 } });
    expect(wrapper.text()).toContain(t('automations.test.sources.sample'));
    expect(wrapper.get('pre').text()).toContain('false');
    expect(wrapper.get('pre').text()).not.toContain('emotes');
    expect(wrapper.get('pre').text()).not.toContain('skip');
    const compact = wrapper.get('.record-inspector__tools button[aria-pressed]');
    expect(compact.attributes('aria-pressed')).toBe('true');
    await compact.trigger('click');
    expect(wrapper.get('pre').text()).toContain('emotes');
    expect(wrapper.get('pre').text()).toContain('skip');
    expect(record.eventData).toEqual({ text: 'message', emotes: [], nested: { skip: null, enabled: false } });
  });

  it('keeps missing payloads in the keyboard navigation order and forwards the back action', async () => {
    const runs = [run('a', 'first'), { ...run('b'), eventData: null }, { ...run('c'), eventData: false }];
    const wrapper = mountWithPlugins(RunEventDataView, { props: { runs, index: 1, back: true } });
    expect(wrapper.text()).toContain(t('automations.eventData.empty'));
    expect(wrapper.find('pre').exists()).toBe(false);
    await wrapper.get('.record-inspector__nav').trigger('keydown', { key: 'ArrowRight' });
    expect(wrapper.emitted('navigate')).toEqual([[2]]);
    await wrapper.setProps({ index: 2 });
    expect(wrapper.get('pre').text()).toBe('false');
    await wrapper.get(`button[aria-label="${t('automations.eventData.back')}"]`).trigger('click');
    expect(wrapper.emitted('close')).toHaveLength(1);
  });

  it('shows the empty message when the run carries no event data', () => {
    const wrapper = mountWithPlugins(RunEventDataView, { props: { runs: [run('a')], index: 0 } });
    expect(wrapper.text()).toContain(t('automations.eventData.empty'));
    expect(wrapper.find('pre').exists()).toBe(false);
  });
});
