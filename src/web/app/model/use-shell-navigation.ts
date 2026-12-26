import { computed, inject, markRaw, onScopeDispose, watch, type Component, type Ref } from 'vue';
import { previewShortcutKey } from '@/entities/plugin/lib/plugin-preview.ts';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter } from 'vue-router';
import { pluginNavId, type PluginNavigationPage } from '../../../automation/plugins/declarative.ts';
import { localizedText } from '@/shared/i18n/i18n.ts';
import { pluginIcon } from '@/shared/ui/icon/plugin-icon-registry.ts';
import type { AppTab, BuiltinAppTab } from '@/types.ts';
import type { NavigationItem, NavigationSection } from '@/widgets/app-navigation/model/navigation-types.ts';
import { pluginPageRouteName, tabFromRoute, tabLocation } from '../router/tab-routes.ts';
import IconChart from '@/shared/ui/icon/icons/IconChart.vue';
import IconChat from '@/shared/ui/icon/icons/IconChat.vue';
import IconCoins from '@/shared/ui/icon/icons/IconCoins.vue';
import IconFlow from '@/shared/ui/icon/icons/IconFlow.vue';
import IconGear from '@/shared/ui/icon/icons/IconGear.vue';
import IconLink from '@/shared/ui/icon/icons/IconLink.vue';
import IconPuzzle from '@/shared/ui/icon/icons/IconPuzzle.vue';

export function useShellNavigation(
  pluginPages: Readonly<Ref<PluginNavigationPage[]>>,
  navigation: { activeTab: Readonly<Ref<AppTab>>; open: (tab: AppTab) => void },
  drawerOpen: Ref<boolean>,
  snapshotReady: Readonly<Ref<boolean>>,
) {
  const { t } = useI18n();
  const route = useRoute();
  const router = useRouter();
  const { activeTab } = navigation;
  // Match the public demo build for its extra reference pages.
  const publicDemo = import.meta.env.VITE_TIKTOOLS_PUBLIC_UI_KIT === '1';
  const builtinPages: ReadonlyArray<{ tab: BuiltinAppTab; label: string; icon: Component }> = [
    { tab: 'feed', label: 'navigation.feed', icon: IconChat },
    { tab: 'points', label: 'navigation.points', icon: IconCoins },
    { tab: 'analytics', label: 'navigation.analytics', icon: IconChart },
    { tab: 'connect', label: 'navigation.connections', icon: IconLink },
    { tab: 'behavior', label: 'navigation.automations', icon: IconFlow },
    { tab: 'plugins', label: 'navigation.plugins', icon: IconPuzzle },
    // Rankings & competitions is still in development: the route stays
    // reachable (#/rankings) and the ranking engine feeds the Live feed, but
    // the page is not listed in navigation yet.
    // { tab: 'rankings', label: 'navigation.rankings', icon: IconChart },
    { tab: 'settings', label: 'navigation.settings', icon: IconGear },
  ];

  const builtinItems = computed<NavigationItem[]>(() =>
    builtinPages.map((page) => ({
      id: page.tab,
      label: t(page.label),
      icon: markRaw(page.icon),
      to: tabLocation(page.tab),
    })),
  );

  const pluginItems = computed<NavigationItem[]>(() =>
    pluginPages.value
      .filter((page) => !page.connectionOnly)
      .map((page) => {
        const tab = pluginNavId(page.pluginId, page.id);
        return { id: tab, label: localizedText(page.title), icon: markRaw(pluginIcon(page.icon)), to: tabLocation(tab) };
      }),
  );

  // Component examples remain directly addressable by the developer docs.
  const previewShortcut = inject(previewShortcutKey, null);
  if (previewShortcut) {
    onScopeDispose(router.beforeEach(to => {
      const shortcut = previewShortcut();
      if (!shortcut || to.fullPath !== shortcut.to) return true;
      drawerOpen.value = false;
      shortcut.open();
      return false;
    }));
  }
  const toolItems = computed<NavigationItem[]>(() => {
    if (!publicDemo) return [];
    const shortcut = previewShortcut?.();
    return [
      ...(shortcut ? [{ id: shortcut.id, label: shortcut.title, icon: markRaw(IconPuzzle), to: shortcut.to }] : []),
      { id: 'demo-diagnostics', label: t('navigation.diagnostics'), icon: markRaw(IconChart), to: '/debug' },
    ];
  });

  const sections = computed<NavigationSection[]>(() => [
    { id: 'workspace', label: t('navigation.sections.workspace'), items: builtinItems.value },
    ...(pluginItems.value.length ? [{ id: 'plugins', label: t('navigation.sections.plugins'), items: pluginItems.value }] : []),
    ...(toolItems.value.length ? [{ id: 'tools', label: t('navigation.sections.tools'), items: toolItems.value }] : []),
  ]);

  const menuPages = computed(() => sections.value.flatMap((section) => section.items));
  const routeTab = computed(() => tabFromRoute(route));

  watch(
    routeTab,
    (tab) => {
      drawerOpen.value = false;
      if (tab) navigation.open(tab);
    },
    { immediate: true },
  );

  // Rejected bookmarks have no active tab for the missing-page watcher to recover.
  watch(
    () => snapshotReady.value && route.name === pluginPageRouteName && routeTab.value === null,
    (rejected) => {
      if (rejected) void router.replace(tabLocation('plugins'));
    },
    { immediate: true },
  );

  watch(activeTab, (tab) => {
    if (tab !== routeTab.value) void router.push(tabLocation(tab));
  });

  function navigate(tab: string): void {
    drawerOpen.value = false;
    const shortcut = previewShortcut?.();
    if (shortcut && shortcut.id === tab) shortcut.open();
    else void router.push(tabLocation(tab as AppTab));
  }

  return { route, router, routeTab, sections, menuPages, navigate };
}
