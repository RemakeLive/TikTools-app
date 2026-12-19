import { expect, test } from 'bun:test';
import { PluginBroker } from '@tiktools/plugin-ui';
import { PluginWebviewHost, controlBackend } from '../../../../src/web/entities/plugin/api/plugin-webview-host/host.ts';
import { createControlClient } from '../../../../src/web/shared/api/control-client.ts';

test('the vendored plugin broker round-trips settings through the app host', async () => {
  type FrameListener = (event: {
    data: unknown;
    origin: string;
    source: unknown;
  }) => void;
  let listener: FrameListener | undefined;
  const origin = 'http://127.0.0.1:39083';
  const frame: WindowProxy = Object.create(null);
  const parent = { postMessage: (message: unknown) => host.handleFrameMessage(message, frame) };
  const previousWindow = Reflect.get(globalThis, 'window');
  const calls: unknown[] = [];
  const control = createControlClient();
  const shell: {
    __webview_on_message__?: (raw: string) => void;
    ipc: { postMessage(raw: string): void };
  } = {
    ipc: {
      postMessage(raw: string) {
        const request: unknown = JSON.parse(raw);
        if (!request || typeof request !== 'object' || !('id' in request) || typeof request.id !== 'string'
          || !('method' in request) || typeof request.method !== 'string' || !('params' in request)) {
          throw new Error('Expected a JSON-RPC request');
        }
        calls.push([request.method, request.params]);
        shell.__webview_on_message__?.(JSON.stringify({
          type: 'rpc-response',
          response: { id: request.id, result: { values: { voice: 'F2' } } },
        }));
      },
    },
  };
  const host = new PluginWebviewHost(frame, {
    pluginId: 'owner.plugin',
    backend: controlBackend('owner.plugin', control, () => 'en', () => 'dark'),
    postToFrame: (data) => listener?.({ data, origin, source: parent }),
  });
  Reflect.set(globalThis, 'window', {
    ...shell,
    parent,
    location: { href: `${origin}/plugin.html` },
    addEventListener(type: string, callback: FrameListener) {
      if (type === 'message') listener = callback;
    },
    removeEventListener(type: string, callback: FrameListener) {
      if (type === 'message' && listener === callback) listener = undefined;
    },
  });
  let broker: PluginBroker | undefined;
  try {
    control.attach();
    // The transport injects the receiver into the actual window object.
    shell.__webview_on_message__ = Reflect.get(globalThis, 'window').__webview_on_message__;
    broker = new PluginBroker();
    expect(broker.transport()).toBe('iframe');
    expect(await broker.getSettings()).toEqual({ voice: 'F2' });
    expect(calls).toEqual([['plugins.settings.get', { pluginId: 'owner.plugin' }]]);
  } finally {
    broker?.dispose();
    host.dispose();
    control.detach();
    if (previousWindow === undefined) Reflect.deleteProperty(globalThis, 'window');
    else Reflect.set(globalThis, 'window', previousWindow);
  }
}, 2000);

