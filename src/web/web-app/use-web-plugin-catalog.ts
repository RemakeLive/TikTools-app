import { computed, reactive, ref, type Ref } from 'vue';
import { useRoute } from 'vue-router';
import { stageManifest } from '@tiktools/stage-alerts';
import { pluginPageRouteName } from '@/app/router/tab-routes.ts';
import type { WebAppCopy } from './copy.ts';
import { mergeCatalogTargets, STAGE_ALERTS_PLUGIN_ID, WEB_PLUGIN_CATALOG, type WebPluginListing } from './plugins.ts';

export function useWebPluginCatalog(t: Readonly<Ref<WebAppCopy>>) {
  const route = useRoute();
  const catalog = ref<WebPluginListing[]>([...WEB_PLUGIN_CATALOG]);
  const installed = reactive(new Set<string>());
  const stagePage = stageManifest.ui.pages[0];
  if (!stagePage) throw new Error('Missing Stage workspace page');
  const stageInstalled = computed(() => installed.has(STAGE_ALERTS_PLUGIN_ID));
  const overlayPages = computed(() => [
    { pluginId: STAGE_ALERTS_PLUGIN_ID, id: stagePage.id, title: { default: t.value.stageAlerts, i18key: '' },
      icon: stagePage.icon, connectionOnly: false },
  ].filter(item => installed.has(item.pluginId)));
  const overlayPlugin = computed(() => route.name === pluginPageRouteName
    ? overlayPages.value.find(item => route.params.pluginId === item.pluginId && route.params.pageId === item.id)?.pluginId
    : undefined);

  function refreshCatalog(listings: Parameters<typeof mergeCatalogTargets>[1]): void {
    catalog.value = mergeCatalogTargets(WEB_PLUGIN_CATALOG, listings);
  }

  function resetCatalog(): void {
    catalog.value = [...WEB_PLUGIN_CATALOG];
    installed.clear();
  }

  return { catalog, installed, refreshCatalog, resetCatalog, stageInstalled, overlayPages, overlayPlugin };
}
