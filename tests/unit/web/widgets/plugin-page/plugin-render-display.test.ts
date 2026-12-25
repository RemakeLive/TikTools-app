import { afterEach, expect, test } from 'vitest';
import type { PluginUiDescriptor } from '@plugin-ui/contracts.ts';
import { installedPluginRenderDisplay } from '@/entities/plugin/lib/plugin-render-display.ts';

const descriptor: PluginUiDescriptor = {
  pluginId: 'example.panel',
  apiVersion: 1,
  mode: 'webview',
  renderMode: 'integrated',
  entry: 'ui/index.html',
  pages: [{ id: 'panel', title: { default: 'Panel', i18key: 'example.panel' } }],
};

afterEach(() => { delete window.__TIKTOOLS_PLUGIN_UI_BASE__; });

test('details report isolation only for a usable page URL on the current host', () => {
  expect(installedPluginRenderDisplay(descriptor, true)?.active).toBe('unavailable');
  window.__TIKTOOLS_PLUGIN_UI_BASE__ = '/fixtures/';
  expect(installedPluginRenderDisplay(descriptor, true)?.active).toBe('iframe');
  expect(installedPluginRenderDisplay(descriptor, false)?.active).toBe('unavailable');
  expect(installedPluginRenderDisplay({ ...descriptor, entry: 'ui/./index.html' }, true)?.active).toBe('unavailable');
  expect(installedPluginRenderDisplay({ ...descriptor, pages: [] }, true)?.active).toBe('unavailable');
});
