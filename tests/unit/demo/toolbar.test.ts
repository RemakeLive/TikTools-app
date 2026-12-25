import { afterEach, describe, expect, it, vi } from 'vitest';
import { mountWithPlugins } from '@/shared/lib/testing/mount.ts';
import { mediaQueryList } from '@tests/unit/support/media-query.ts';
import DemoToolbar from '@demo/DemoToolbar.vue';
import { demoTestId } from '@demo/test-ids.ts';

const props = {
  locale: 'en', paused: true, busy: false, events: 0, status: 'ready',
  guideState: 'idle', failure: false, ready: true, docsUrl: '/', metrics: '', showStep: true,
} as const;
const testId = (id: string) => `[data-testid="${id}"]`;
afterEach(() => vi.unstubAllGlobals());

describe('responsive demo controls', () => {
  it('starts collapsed on a phone, expands on demand and emits the same playback actions', async () => {
    vi.stubGlobal('matchMedia', () => mediaQueryList(true));
    const wrapper = mountWithPlugins(DemoToolbar, { props });
    expect(wrapper.find(testId(demoTestId.controlsPanel)).exists()).toBe(false);
    await wrapper.get(testId(demoTestId.openControls)).trigger('click');
    expect(wrapper.find(testId(demoTestId.controlsPanel)).exists()).toBe(true);
    await wrapper.get(testId(demoTestId.step)).trigger('click');
    expect(wrapper.emitted('step')).toHaveLength(1);
    await wrapper.get(testId(demoTestId.closeControls)).trigger('click');
    expect(wrapper.find(testId(demoTestId.controlsPanel)).exists()).toBe(false);
    wrapper.unmount();
  });

  it('retains the open controls on desktop', () => {
    vi.stubGlobal('matchMedia', () => mediaQueryList(false));
    const wrapper = mountWithPlugins(DemoToolbar, { props });
    expect(wrapper.find(testId(demoTestId.controlsPanel)).exists()).toBe(true);
    expect(wrapper.find(testId(demoTestId.openControls)).exists()).toBe(false);
    wrapper.unmount();
  });
});
