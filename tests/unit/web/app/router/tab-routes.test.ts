import { defineComponent, ref } from 'vue';
import { flushPromises } from '@vue/test-utils';
import { mountWithPlugins } from '@/shared/lib/testing/mount.ts';
import { useShellNavigation } from '@/app/model/use-shell-navigation.ts';
import { describe, expect, it } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';
import { mergePluginNavigationPages, mergePluginPages, parsePluginNavId, pluginNavId } from '@automation/plugins/declarative.ts';
import { PLUGIN_ID } from '@tests/shared/index.ts';
import { routes } from '@/app/router/routes.ts';
import { builtinTabPaths, tabFromRoute, tabLocation } from '@/app/router/tab-routes.ts';
import type { AppTab, BuiltinAppTab } from '@/types.ts';

const isBuiltinTab = (tab: string): tab is BuiltinAppTab => Object.hasOwn(builtinTabPaths, tab);

function createTestRouter() {
  return createRouter({ history: createMemoryHistory(), routes });
}

describe('tab routes', () => {
  it('maps every builtin tab to a route that resolves back to it', () => {
    const router = createTestRouter();
    for (const [tab, path] of Object.entries(builtinTabPaths)) {
      if (!isBuiltinTab(tab)) throw new Error(`Unexpected builtin tab ${tab}`);
      expect(tabLocation(tab)).toBe(path);
      expect(tabFromRoute(router.resolve(path))).toBe(tab);
    }
  });

  it('round-trips plugin page tabs through route params', () => {
    const router = createTestRouter();
    const resolved = router.resolve(tabLocation('plugin:sonicboom:voices'));
    expect(resolved.path).toBe('/plugins/sonicboom/voices');
    expect(tabFromRoute(resolved)).toBe('plugin:sonicboom:voices');
  });

  it('projects only routable legacy pages and preserves historical plugin links', () => {
    const router = createTestRouter();
    const legacy = {
      pluginId: PLUGIN_ID.sonicboomServer,
      id: 'tts',
      title: { default: 'Voices' },
      sections: [{ kind: 'form' }],
    };
    const pages = mergePluginPages([
      { ...legacy, pluginId: 'a:b' },
      { ...legacy, id: 'a/b' },
      { ...legacy, pluginId: 'a/b' },
      { ...legacy, id: 'a:b' },
      legacy,
      { ...legacy, pluginId: 'my-plugin', id: 'settings_v2' },
    ]);
    expect(pages).toHaveLength(2);
    const navigation = mergePluginNavigationPages(pages, []);
    const paths = navigation.map(({ pluginId, id }) => {
      const tab = pluginNavId(pluginId, id);
      const route = router.resolve(tabLocation(tab));
      expect(tabFromRoute(route)).toBe(tab);
      return route.path;
    });
    expect(paths).toEqual(['/plugins/sonicboom.server/tts', '/plugins/my-plugin/settings_v2']);
  });

  it.each(['a:b', 'a/b'])('rejects ambiguous route segments %s in either position', (invalid) => {
    const router = createTestRouter();
    const encoded = encodeURIComponent(invalid);
    expect(tabFromRoute(router.resolve('/plugins/' + encoded + '/voices'))).toBeNull();
    expect(tabFromRoute(router.resolve('/plugins/sonicboom/' + encoded))).toBeNull();
    expect(parsePluginNavId(pluginNavId(invalid, 'voices'))).toBeUndefined();
    expect(parsePluginNavId(pluginNavId('sonicboom', invalid))).toBeUndefined();
  });

  it('replaces a rejected plugin bookmark only after inventory loads', async () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/plugins/:pluginId/:pageId', name: 'plugin-page', component: {} },
        { path: '/plugins', name: 'plugins', meta: { tab: 'plugins' }, component: {} },
      ],
    });
    const ready = ref(false);
    const activeTab = ref<AppTab>('feed');
    const bookmark = '/plugins/sonicboom/old%3Apage';
    await router.push(bookmark);
    const shell = defineComponent({
      setup() {
        useShellNavigation(ref([]), { activeTab, open: (tab) => { activeTab.value = tab; } }, ref(false), ready);
        return () => null;
      },
    });
    const wrapper = mountWithPlugins(shell, { global: { plugins: [router] } });
    try {
      await flushPromises();
      expect(router.currentRoute.value.path).toBe(bookmark);
      ready.value = true;
      await flushPromises();
      expect(router.currentRoute.value.path).toBe('/plugins');
      expect(activeTab.value).toBe('plugins');
    } finally {
      wrapper.unmount();
    }
  });

  it('falls back to the feed for unknown tabs', () => {
    expect(Reflect.apply(tabLocation, undefined, ['unknown'])).toBe('/feed');
  });

  it('redirects unknown paths to the home route', async () => {
    const router = createTestRouter();
    await router.push('/does-not-exist');
    expect(router.currentRoute.value.matched[0]?.path).toBe('/');
  });
});
