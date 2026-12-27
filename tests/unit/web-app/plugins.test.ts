import { describe, expect, test } from 'vitest';
import { PLUGIN_ID } from '@tests/shared/index.ts';
import {
  mergeCatalogTargets,
  pluginInstallable,
  pluginSupportsWeb,
  WEB_PLUGIN_CATALOG,
} from '@/web-app/plugins.ts';

describe('web plugin capability gating', () => {
  test('Stage Alerts is installable on the web target', () => {
    const stage = WEB_PLUGIN_CATALOG.find(entry => entry.id === 'tiktools.stage-alerts');
    expect(stage).toBeDefined();
    if (!stage) return;
    expect(pluginSupportsWeb(stage)).toBe(true);
    expect(pluginInstallable(stage)).toBe(true);
  });

  test('declarative overlays stay unavailable until a runtime exists', () => {
    const declarative = WEB_PLUGIN_CATALOG.find(entry => entry.id === 'overlay.declarative');
    expect(declarative).toBeDefined();
    if (!declarative) return;
    expect(pluginSupportsWeb(declarative)).toBe(true);
    expect(pluginInstallable(declarative)).toBe(false);
  });

  test('native desktop plugins stay locked', () => {
    for (const id of ['hotkeys', 'minecraft', 'peak', PLUGIN_ID.repoGame, 'sonora', 'local-actions']) {
      const plugin = WEB_PLUGIN_CATALOG.find(entry => entry.id === id);
      expect(plugin).toBeDefined();
      if (!plugin) continue;
      expect(pluginSupportsWeb(plugin)).toBe(false);
    }
  });

  test('remote catalog targets override the local listing', () => {
    const merged = mergeCatalogTargets(WEB_PLUGIN_CATALOG, [{ id: 'hotkeys', targets: ['web'] }]);
    const hotkeys = merged.find(entry => entry.id === 'hotkeys');
    expect(hotkeys?.targets).toEqual(['web']);
  });
});
