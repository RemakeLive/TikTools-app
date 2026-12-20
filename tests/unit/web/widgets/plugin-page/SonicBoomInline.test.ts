import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { afterEach, expect, test } from 'vitest';
import { i18n } from '@/shared/i18n/i18n.ts';
import { controlBackend } from '@/entities/plugin/api/plugin-webview-host.ts';
import { createSonicBoomInline, supportsSonicBoomInline } from '@/entities/plugin/lib/sonicboom-inline.ts';
import { createFakeControlClient } from '@/shared/lib/testing/fake-control-client.ts';
import SonicBoomInline from '@/widgets/plugin-page/ui/SonicBoomInline.vue';

import { PLUGIN_ID, RPC } from '../../../../shared/index.ts';

enableAutoUnmount(afterEach);

test('only the installed SonicBoom TTS page can select the first-party inline view', () => {
  expect(supportsSonicBoomInline(PLUGIN_ID.sonicboomServer, 'tts')).toBe(true);
  expect(supportsSonicBoomInline(PLUGIN_ID.sonicboomServer, 'connection')).toBe(false);
  expect(supportsSonicBoomInline('other.plugin', 'tts')).toBe(false);
});

test('renders without an iframe and sends speech and playback through the scoped control API', async () => {
  const signals: AbortSignal[] = [];
  const host = createFakeControlClient((method, params, options) => {
    if (options?.signal) signals.push(options.signal);
    if (method === RPC.pluginsSettingsGet) {
      return { values: { tts: { providerId: 'supertonic', defaultVoice: 'supertonic:M1', language: 'es' } } };
    }
    if (method === 'plugins.options') {
      return { options: params?.source === 'plugin-action-options:sonicboom.server.speak:provider'
        ? [{ value: 'supertonic', label: 'Supertonic' }, { value: 'off', label: 'Unavailable', disabled: true }]
        : [{ value: 'supertonic:M1', label: 'M1' }] };
    }
    if (method === 'plugins.action.execute') {
      return params?.actionType === 'sonicboom.server.stop' ? { ok: false, error: 'Server offline' } : { ok: true };
    }
    throw new Error(method);
  });
  const backend = controlBackend(PLUGIN_ID.sonicboomServer, host.client, () => 'en', () => 'dark');
  const wrapper = mount(SonicBoomInline, { props: { backend }, global: { plugins: [i18n] } });
  await flushPromises();
  expect(wrapper.find('iframe').exists()).toBe(false);
  expect(wrapper.findAll('option').map(option => option.text())).toEqual(['Supertonic', 'M1']);
  expect(wrapper.get('button[type="submit"]').attributes('disabled')).toBeDefined();
  await wrapper.get('textarea').setValue(' Hola ');
  await wrapper.get('form').trigger('submit');
  await flushPromises();
  expect(wrapper.get('[role="status"]').text()).toBe('Speech queued');
  expect(host.calls.find(call => call.method === 'plugins.action.execute')?.params).toEqual({
    pluginId: PLUGIN_ID.sonicboomServer, actionType: PLUGIN_ID.sonicboomServerSpeak, live: true,
    config: { text: 'Hola', provider: 'supertonic', voice: 'supertonic:M1', language: 'es', playNow: false },
  });
  for (const label of ['Pause', 'Resume', 'Skip', 'Stop']) {
    const button = wrapper.findAll('button').find(candidate => candidate.text() === label);
    await button?.trigger('click');
    await flushPromises();
  }
  expect(host.calls.filter(call => call.method === 'plugins.action.execute').map(call => call.params?.actionType)).toEqual([
    PLUGIN_ID.sonicboomServerSpeak, 'sonicboom.server.pause', 'sonicboom.server.resume', 'sonicboom.server.skip', 'sonicboom.server.stop',
  ]);
  expect(wrapper.get('[role="alert"]').text()).toBe('Server offline');
  wrapper.unmount();
  expect(signals.length).toBeGreaterThan(0);
  expect(signals.every(signal => signal.aborted)).toBe(true);
});

test('does not treat malformed replies as successful playback', async () => {
  const host = createFakeControlClient(() => null);
  const backend = controlBackend(PLUGIN_ID.sonicboomServer, host.client, () => 'en', () => 'dark');
  const sonic = createSonicBoomInline(backend, new AbortController().signal);
  await expect(sonic.playback('pause')).rejects.toThrow('Invalid response from SonicBoom');
  await expect(sonic.speak(' ', 'supertonic', 'supertonic:M1', 'es')).rejects.toThrow('enter text');
  expect(host.calls).toHaveLength(1);
});
