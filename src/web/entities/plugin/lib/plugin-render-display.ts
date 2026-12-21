import type { PluginUiDescriptor } from '@plugin-ui/contracts.ts';
import { resolvePluginRenderMode, type PluginRenderModeDecision } from '@plugin-ui/render-mode.ts';

/** Installed web packages remain isolated until native verified admission is available. */
export function installedPluginRenderDisplay(
  descriptor: PluginUiDescriptor | undefined,
  enabled: boolean,
): PluginRenderModeDecision | undefined {
  if (descriptor?.mode !== 'webview') return undefined;
  return resolvePluginRenderMode({
    requested: descriptor.renderMode,
    iframeAvailable: enabled && Boolean(descriptor.entry),
  });
}
