import { enableAutoUnmount } from '@vue/test-utils';
import { afterEach, describe, expect, test, vi } from 'vitest';

import type { BrokerBackend } from '@/entities/plugin/api/plugin-webview-host.ts';
import { createFakeControlClient, storePlugins } from '@/shared/lib/testing/fake-control-client.ts';
import { mountWithPlugins } from '@/shared/lib/testing/mount.ts';
import PluginInlineFrame from '@/widgets/plugin-page/ui/PluginInlineFrame.vue';

const hostMock = vi.hoisted(() => ({
  dispose: vi.fn(),
  handleFrameMessage: vi.fn(),
}));

vi.mock('@/entities/plugin/api/plugin-webview-host.ts', () => ({
  PluginWebviewHost: class {
    dispose = hostMock.dispose;
    handleFrameMessage = hostMock.handleFrameMessage;
  },
}));

enableAutoUnmount(afterEach);
afterEach(() => vi.restoreAllMocks());

const backend: BrokerBackend = {
  getSettings: () => Promise.resolve({}),
  pickMedia: () => Promise.resolve(null),
  setSettings: () => Promise.resolve({}),
  executeAction: () => Promise.resolve(null),
  getOptions: () => Promise.resolve({ options: [], selected: null }),
  getLocale: () => Promise.resolve('en'),
  getTheme: () => Promise.resolve('dark'),
};

function mountFrame() {
  const control = createFakeControlClient(() => ({}));
  return mountWithPlugins(PluginInlineFrame, {
    props: {
      pluginId: 'tiktools.remote-control',
      src: 'http://127.0.0.1/__plugins/plugin/index.html',
      backend,
    },
    global: {
      plugins: storePlugins(control.client),
    },
  });
}

describe('PluginInlineFrame', () => {
  test('shows a loading state until the iframe finishes loading', async () => {
    const wrapper = mountFrame();

    expect(wrapper.text()).toContain('Loading plugin view…');
    expect(wrapper.get('iframe').attributes('style')).toContain('display: none');

    await wrapper.get('iframe').trigger('load');

    expect(wrapper.text()).not.toContain('Loading plugin view…');
    expect(wrapper.get('iframe').attributes('style') ?? '').not.toContain('display: none');
  });
});

test('only the mounted opaque frame can use the broker until a new document loads', async () => {
  hostMock.handleFrameMessage.mockClear();
  vi.spyOn(HTMLIFrameElement.prototype, 'contentWindow', 'get').mockReturnValue(window);
  hostMock.dispose.mockClear();
  const wrapper = mountFrame();
  const frame = wrapper.get('iframe');
  const source = frame.element.contentWindow;
  if (!source) throw new Error('Expected a frame window');
  const send = (origin: string, sender: Window | null) => {
    window.dispatchEvent(new MessageEvent('message', { source: sender, origin, data: { topic: 'host.theme' } }));
  };

  await frame.trigger('load');
  send('https://example.org', source);
  send('null', null);
  expect(hostMock.handleFrameMessage).not.toHaveBeenCalled();
  send('null', source);
  expect(hostMock.handleFrameMessage).toHaveBeenCalledTimes(1);

  await frame.trigger('load');
  expect(hostMock.dispose).toHaveBeenCalledOnce();
  send('null', source);
  expect(hostMock.handleFrameMessage).toHaveBeenCalledTimes(1);
});
