import { describe, expect, test, vi } from 'vitest';
import { ref, shallowRef } from 'vue';
import { manifests } from '@tiktools/browser-inference/models';
import { defined, PLUGIN_ID } from '@tests/shared/index.ts';
import { webAppCopy } from '@/web-app/copy.ts';
import { selection, selectionId } from '@/web-app/inference-plugins.ts';
import {
  createHostedPlugins,
  mergeCatalogTargets,
  pluginInstallable,
  pluginSupportsWeb,
  STAGE_ALERTS_PLUGIN_ID,
  WEB_PLUGIN_CATALOG,
} from '@/web-app/plugins.ts';

describe('web plugin capability gating', () => {
  test('Stage Alerts is installable on the web target', () => {
    const stage = defined(WEB_PLUGIN_CATALOG.find(entry => entry.id === STAGE_ALERTS_PLUGIN_ID), 'Stage Alerts');
    expect(pluginSupportsWeb(stage)).toBe(true);
    expect(pluginInstallable(stage)).toBe(true);
  });

  test('only the reviewed caption renderer is available for declarative overlays', () => {
    const declarative = defined(WEB_PLUGIN_CATALOG.find(entry => entry.id === 'overlay.declarative'), 'declarative');
    expect(pluginSupportsWeb(declarative)).toBe(true);
    expect(pluginInstallable(declarative)).toBe(true);
    expect(pluginInstallable({ ...declarative, id: 'unknown' })).toBe(false);
    expect(pluginInstallable({ ...declarative, targets: ['desktop'] })).toBe(false);
  });

  test('native desktop plugins stay locked', () => {
    for (const id of ['hotkeys', 'minecraft', 'peak', PLUGIN_ID.repoGame, 'sonora', 'local-actions']) {
      const plugin = defined(WEB_PLUGIN_CATALOG.find(entry => entry.id === id), id);
      expect(pluginSupportsWeb(plugin)).toBe(false);
      expect(pluginInstallable(plugin)).toBe(false);
    }
  });

  test('remote catalog targets cannot install native code or hide bundled browser adapters', () => {
    const merged = mergeCatalogTargets(WEB_PLUGIN_CATALOG, [{ id: 'hotkeys', targets: ['web'] }]);
    const hotkeys = defined(merged.find(entry => entry.id === 'hotkeys'), 'hotkeys');
    expect(hotkeys.targets).toEqual(['web']);
    expect(pluginInstallable(hotkeys)).toBe(false);
    expect(pluginInstallable({ ...hotkeys, runtime: 'browser' })).toBe(false);

    const adapters = Object.values(manifests);
    const remote = adapters.map(plugin => ({ id: plugin.id, targets: ['desktop'] }));
    const catalog = mergeCatalogTargets(WEB_PLUGIN_CATALOG, remote);
    for (const plugin of adapters) {
      const adapter = defined(catalog.find(item => item.id === plugin.id), plugin.name);
      expect(adapter.targets).toEqual(['web']);
      expect(pluginInstallable(adapter)).toBe(true);
      expect(pluginInstallable({ ...adapter, targets: ['desktop'] })).toBe(false);
    }
  });

  test('browser plugins install from the web group and open their settings on subsequent activation', () => {
    const busy = ref(true);
    const installed = ref(new Set<string>());
    const install = vi.fn(async () => {});
    const open = vi.fn();
    const copy = webAppCopy.en;
    const catalog = createHostedPlugins({
      catalog: shallowRef(WEB_PLUGIN_CATALOG), copy: shallowRef(copy), busy, error: ref(''),
      installed: id => installed.value.has(id), install, open,
    });
    const entry = (id: string) => defined(catalog.entries.value.find(item => item.id === id), id);
    expect(entry(PLUGIN_ID.repoGame).group).toEqual({ id: 'desktop', label: copy.desktopPlugins });
    catalog.activate(manifests.speech.id);
    busy.value = false;
    catalog.activate(PLUGIN_ID.repoGame);
    expect(install).not.toHaveBeenCalled();
    expect(open).not.toHaveBeenCalled();

    for (const plugin of Object.values(manifests)) {
      expect(entry(plugin.id)).toMatchObject({
        title: plugin.name, installed: false, group: { id: 'web', label: copy.webPlugins },
      });
      expect(entry(plugin.id).unavailable).toBeUndefined();
      catalog.activate(plugin.id);
      expect(install).toHaveBeenLastCalledWith(expect.objectContaining({ id: plugin.id, runtime: 'browser' }));
      installed.value.add(plugin.id);
      expect(entry(plugin.id).installed).toBe(true);
      catalog.activate(plugin.id);
      expect(open).toHaveBeenLastCalledWith(plugin.id);
    }
    expect(install).toHaveBeenCalledTimes(2);
    expect(open).toHaveBeenCalledTimes(2);
  });

  test('only an enabled preference for the matching plugin and bundled version selects an adapter', () => {
    const plugin = manifests.speech;
    const document = { schema: 'plugin-selection/v1', enabled: true, plugin_id: plugin.id, version: plugin.version };
    const row = { id: selectionId(plugin), revision: 1, document };
    expect(selection(plugin, row)).toBe(true);
    expect(selection(plugin, { ...row, document: { ...document, enabled: false } })).toBe(false);
    expect(selection(plugin, { ...row, document: { ...document, version: 'older' } })).toBe(false);
    expect(() => selection(manifests.moderation, row)).toThrow();
    for (const invalid of [{ schema: 'invalid' }, { plugin_id: manifests.moderation.id }, { enabled: 'true' }, { version: 1 }]) {
      expect(() => selection(plugin, { ...row, document: { ...document, ...invalid } })).toThrow();
    }
  });
});
