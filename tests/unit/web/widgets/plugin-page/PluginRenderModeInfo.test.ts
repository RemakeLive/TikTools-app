import { enableAutoUnmount, mount } from '@vue/test-utils';
import { afterEach, describe, expect, test } from 'vitest';

import PluginRenderModeInfo from '@/widgets/plugin-page/ui/PluginRenderModeInfo.vue';

enableAutoUnmount(afterEach);

describe('PluginRenderModeInfo', () => {
  test('distinguishes the integrated request from the isolated view', () => {
    const wrapper = mount(PluginRenderModeInfo, {
      props: { result: { requested: 'integrated', active: 'iframe', reason: 'approval-required' } },
    });

    expect(wrapper.get('section').attributes('aria-label')).toBe('Plugin rendering');
    expect(wrapper.findAll('dt').map((entry) => entry.text())).toEqual(['Requested mode', 'Active mode', 'Reason']);
    expect(wrapper.findAll('dd').map((entry) => entry.text())).toEqual([
      'Integrated',
      'Isolated (iframe)',
      'Using the isolated view: This version has not been approved for integrated rendering.',
    ]);
    expect(wrapper.find('button, a').exists()).toBe(false);
  });

  test('reports unavailable rather than claiming a fallback in Spanish', () => {
    const wrapper = mount(PluginRenderModeInfo, {
      props: {
        locale: 'es-PE',
        result: { requested: 'integrated', active: 'unavailable', reason: 'iframe-unavailable' },
      },
    });

    expect(wrapper.get('section').attributes('lang')).toBe('es');
    expect(wrapper.findAll('dd').map((entry) => entry.text())).toEqual([
      'Integrado',
      'No disponible',
      'Este paquete no incluye una vista aislada.',
    ]);
  });

  test('updates the status after approval without remounting', async () => {
    const wrapper = mount(PluginRenderModeInfo, {
      props: {
        locale: 'de-DE',
        result: { requested: 'integrated', active: 'iframe', reason: 'verification-required' },
      },
    });

    await wrapper.setProps({ result: { requested: 'integrated', active: 'integrated', reason: 'approved' } });

    expect(wrapper.get('section').attributes('aria-live')).toBe('polite');
    expect(wrapper.get('section').attributes('lang')).toBe('en');
    expect(wrapper.findAll('dd').map((entry) => entry.text())).toEqual([
      'Integrated',
      'Integrated',
      'This exact package was approved for integrated rendering.',
    ]);
  });
});
