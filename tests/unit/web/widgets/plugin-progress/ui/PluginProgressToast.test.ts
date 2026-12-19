import { enableAutoUnmount } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import { translator } from '@/shared/i18n/test-message.ts';
import { mountWithPlugins } from '@/shared/lib/testing/mount.ts';
import PluginProgressToast from '../../../../../../src/web/widgets/plugin-progress/ui/PluginProgressToast.vue';
import { PLUGIN_ID } from '../../../../../shared/index.ts';

const t = translator();
const event = {
  type: 'plugin-progress',
  pluginId: PLUGIN_ID.acmeTts,
  message: 'Host message',
} as const;

enableAutoUnmount(afterEach);

describe('PluginProgressToast', () => {
  it('keeps download and loading phases distinct and forwards dismissal', async () => {
    const wrapper = mountWithPlugins(PluginProgressToast, {
      props: { progress: { ...event, state: 'downloading', progress: 0.56 } },
    });
    const status = wrapper.get('[role="status"]');
    expect(status.text()).toContain(event.pluginId);
    expect(status.text()).toContain(event.message);
    expect(status.text()).toContain(t('plugins.progress.downloading'));
    expect(wrapper.get('[role="progressbar"]').attributes('aria-valuenow')).toBe('56');
    await wrapper.setProps({ progress: { ...event, state: 'loading' } });
    expect(status.text()).toContain(t('plugins.progress.loading'));
    expect(wrapper.get('[role="progressbar"]').attributes('aria-valuenow')).toBeUndefined();
    await wrapper.get(`button[aria-label="${t('common.close')}"]`).trigger('click');
    expect(wrapper.emitted('dismiss')).toHaveLength(1);
  });

  it('stops indeterminate progress on failure and announces completion on success', async () => {
    const wrapper = mountWithPlugins(PluginProgressToast, {
      props: { progress: { ...event, state: 'failed' } },
    });
    expect(wrapper.get('[role="status"]').text()).toContain(t('plugins.progress.failed'));
    expect(wrapper.find('[role="progressbar"]').exists()).toBe(false);
    await wrapper.setProps({ progress: { ...event, state: 'ready' } });
    expect(wrapper.get('[role="status"]').text()).toContain(t('plugins.progress.ready'));
    expect(wrapper.get('[role="progressbar"]').attributes('aria-valuenow')).toBe('100');
  });
});
