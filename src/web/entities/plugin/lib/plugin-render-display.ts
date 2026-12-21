import type { PluginUiDescriptor } from '@plugin-ui/contracts.ts';
import { resolvePluginRenderMode, type PluginRenderModeDecision } from '@plugin-ui/render-mode.ts';
import { pluginUiUrl } from '../api/plugin-webview-host/plugin-ui-url.ts';

/** Installed web packages remain isolated until native verified admission is available. */
export function installedPluginRenderDisplay(
  descriptor: PluginUiDescriptor | undefined,
  enabled: boolean,
): PluginRenderModeDecision | undefined {
  if (descriptor?.mode !== 'webview') return undefined;
  const { entry, pages, pluginId } = descriptor;
  return resolvePluginRenderMode({
    requested: descriptor.renderMode,
    iframeAvailable: enabled && !!entry && pages.some(page => pluginUiUrl(pluginId, entry, page.id) !== null),
  });
}
