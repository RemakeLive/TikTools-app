<script setup lang="ts">
import { useCatalogStore } from '@/entities/catalog/model/catalog-store.ts';
import { computed, inject, nextTick, onMounted, ref, useTemplateRef, watch } from 'vue';
import { routeLocationKey, routerKey } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { useHostedWorkspace } from '@/shared/model/hosted-workspace.ts';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import IconFlow from '@/shared/ui/icon/icons/IconFlow.vue';
import WebResourceLink from '@/web-app/WebResourceLink.vue';
import { usePluginControls } from '@/features/manage-plugins/model/use-plugin-controls.ts';
import InstallPluginDialog from '@/features/install-plugin/ui/InstallPluginDialog.vue';
import type { PluginCatalogTab, PluginsPanelTab } from '@/entities/plugin/lib/plugin-catalog.ts';
import type { PluginCommand } from '@/entities/plugin/lib/plugin-menu.ts';
import { OFFICIAL_REGISTRY, parseRemoteSelection, remoteSelection } from '@/entities/plugin-package/lib/package-format.ts';
import { usePackagesStore } from '@/entities/plugin-package/model/packages-store.ts';
import { useProcessorsStore } from '@/entities/processor/model/processors-store.ts';
import { useCapabilityStore } from '@/entities/runtime/model/capabilities-store.ts';
import { loadViewState } from '@/shared/lib/view-state.ts';
import { usePersistentViewState } from '@/shared/composables/use-persistent-view-state.ts';
import { useControlClient } from '@/shared/api/use-control-client.ts';
import { usePluginSyncAdapter } from '@/features/manage-plugins/model/use-plugin-sync-adapter.ts';
import { useGuideActions } from '@/features/guided-help/model/use-guide-actions.ts';
import { guideAction, guideScope as guideScopeNames } from '@/features/guided-help/model/guide-vocabulary.ts';
import PluginCatalog from '@/widgets/plugin-catalog/ui/PluginCatalog.vue';
import type { PluginDetailsRequest, PluginDetailsTab } from '@/widgets/plugin-details/model/details-tab.ts';
import PluginDetails from '@/widgets/plugin-details/ui/PluginDetails.vue';
import PluginJobsPanel from '@/widgets/plugin-jobs/ui/PluginJobsPanel.vue';
import PluginPreferences from '@/widgets/plugin-preferences/ui/PluginPreferences.vue';
import ProcessorDetails from '@/widgets/plugin-processors/ui/ProcessorDetails.vue';
import ProcessorsPanel from '@/widgets/plugin-processors/ui/ProcessorsPanel.vue';
import RemotePluginDetails from '@/widgets/plugin-remote-details/ui/RemotePluginDetails.vue';
import { PLUGINS_PAGE_CLASSES } from './plugins-page-classes.ts';

type PluginsView = 'plugins' | 'processors';

const hosted = useHostedWorkspace();
const { t } = useI18n();
const control = useControlClient();
const plugins = usePluginControls();
const syncAdapter = usePluginSyncAdapter();
const packages = usePackagesStore();
const processorsStore = useProcessorsStore();
const capabilities = useCapabilityStore();
const saved = hosted ? undefined : loadViewState().plugins;

/**
 * The installed plugins are the entry point. A saved `catalog` or `cloud` view (the removed Cloud
 * catalog pages) falls back to it; only processors count as an explicit choice.
 */
function restoreView(state: typeof saved): PluginsView | null {
  return state?.view === 'processors' ? 'processors' : null;
}
const view = ref<PluginsView | null>(restoreView(saved));
const catalog = ref<PluginCatalogTab>(hosted ? 'browse' : saved?.catalog ?? 'installed');
const query = ref(saved?.query ?? '');
const processorQuery = ref('');
const selected = ref<string | null>(saved?.selected ?? null);
const detailsTab = ref<PluginDetailsTab>(saved?.details ?? 'general');
const pluginSettingsDirty = ref(false);
/** Key of the open processor; like the open plugin, it replaces the list inside the same panel. */
const processorSelected = ref<string | null>(null);
/** Plugin-wide preferences replace the catalog like a detail does; `?view=preferences` opens them directly. */
const route = inject(routeLocationKey, null);
const router = inject(routerKey, null);
const preferencesOpen = ref(!hosted && route?.query.view === 'preferences');

function openPlugin(id: string): void {
  if (hosted) return hosted.plugins.activate(id);
  selected.value = id;
}

const rescanning = ref(false);
async function rescan(): Promise<void> {
  if (rescanning.value) return;
  rescanning.value = true;
  try {
    // The host publishes workflow.changed, which refreshes the behavior
    // snapshot (and therefore the sidebar pages) in the automation store.
    await control.call('plugins.rescan', {});
  } catch (error) {
    plugins.behaviorError.value = error instanceof Error ? error.message : String(error);
  } finally {
    rescanning.value = false;
  }
}

/** Handed to the details panel, which owns the uninstall dialog and test result. */
const detailsRequest = ref<PluginDetailsRequest | null>(null);

function runCommand(id: string, command: PluginCommand): void {
  const plugin = behavior.value.plugins.find((entry) => entry.descriptor.id === id);
  if (!plugin) return;
  switch (command) {
    case 'toggle-enabled':
      plugins.setEnabled(id, !plugin.enabled);
      return;
    case 'install':
      plugins.setInstalled(id, true);
      return;
    case 'remove':
      plugins.setInstalled(id, false);
      return;
    case 'settings':
    case 'connection':
    case 'versions':
      openPlugin(id);
      // After the selection watcher, which resets the tab to General.
      void nextTick(() => { detailsTab.value = command; });
      return;
    case 'uninstall':
    case 'test':
      openPlugin(id);
      detailsRequest.value = command;
      return;
    default:
      openPlugin(id);
  }
}

const behavior = computed(() => plugins.behavior.value);
const activeView = computed<PluginsView>(() => view.value ?? 'plugins');
/** The panel's tabs: processors are a view of their own, the others are the catalog tabs of the plugins view. */
const panelTab = computed<PluginsPanelTab>({
  get: () => (activeView.value === 'processors' ? 'processors' : catalog.value),
  set: (next) => {
    if (next === 'processors') {
      view.value = 'processors';
      return;
    }
    view.value = 'plugins';
    catalog.value = next;
  },
});
const selectedPlugin = computed(
  () => behavior.value.plugins.find((plugin) => plugin.descriptor.id === selected.value) ?? null,
);
watch(selected, (next, previous) => {
  pluginSettingsDirty.value = false;
  if (next !== null && next !== previous) detailsTab.value = 'general';
});
watch(detailsTab, (next) => { if (next !== 'settings') pluginSettingsDirty.value = false; });

const selectedRemote = computed(() => parseRemoteSelection(selected.value));
/** The open plugin replaces the catalog in the panel; closing it is the back arrow. */
const detailsOpen = computed(() => activeView.value === 'plugins' && Boolean(selectedPlugin.value || selectedRemote.value));

function closePreferences(): void {
  preferencesOpen.value = false;
  if (route?.query.view) void router?.replace({ query: {} });
}

function closeDetails(): void {
  selected.value = null;
  detailsRequest.value = null;
}
const updateEntries = computed(() => packages.updates?.updates ?? []);
const remoteEntries = computed(() => packages.searchResults?.entries ?? []);
/**
 * Explore lists the Cloud catalog unless the host says it does not serve it: `undefined`
 * (discovery pending) keeps calling, `false` falls back to the registry search of older hosts.
 */
const exploreCatalog = computed(() => !hosted && capabilities.supports('catalog.items') !== false);
/** Registry fallback only: unknown until the registry list loads; only `false` shows the unavailable state. */
const marketplaceAvailable = computed(() =>
  packages.registriesLoaded ? packages.registries.some((registry) => registry.enabled) : undefined,
);

function search(): void {
  void packages.search();
}

function openCatalogTab(next: PluginCatalogTab): void {
  if (hosted) return;
  if (next === 'browse' && !exploreCatalog.value && !packages.searchResults && !packages.searching) search();
}

/** Older hosts: the registry list and its search back Explore. */
function loadRegistryExplore(): void {
  void packages.loadRegistries();
  openCatalogTab(catalog.value);
}

const explore = useCatalogStore();
const guideScope = useTemplateRef<HTMLElement>('guideScope');
if (!hosted) useGuideActions(guideScopeNames.plugins, {
    [guideAction.plugins.showCatalog]: () => {
      if (!preferencesOpen.value && activeView.value === 'plugins' && !detailsOpen.value) return false;
      // The settings and connection editors may contain unsaved work.
      if (selectedPlugin.value && detailsOpen.value && ['settings', 'connection'].includes(detailsTab.value)) return false;
      closePreferences();
      closeDetails();
      view.value = 'plugins';
      return true;
    },
    [`${guideAction.plugins.search}:*`]: async ({ action }) => {
      if (!exploreCatalog.value || preferencesOpen.value || pluginSettingsDirty.value ||
        (detailsOpen.value && detailsTab.value === 'connection')) return 'blocked';
      const text = action.slice(guideAction.plugins.search.length + 1).trim();
      if (!text || text.length > 100) return false;
      closeDetails();
      view.value = 'plugins';
      catalog.value = 'browse';
      await explore.setFilters({ ...explore.filters, text, type: 'plugin', view: 'all' });
      return true;
    },
    [`${guideAction.plugins.openResult}:*`]: ({ action }) => {
      if (preferencesOpen.value || detailsOpen.value || catalog.value !== 'browse' || !exploreCatalog.value) return 'blocked';
      const id = action.slice(guideAction.plugins.openResult.length + 1);
      const result = explore.items.find(item => item.kind === 'plugin' && item.id === id);
      if (!result || !result.published || result.yanked) return false;
      const installed = behavior.value.plugins.some(item => item.descriptor.id === id && item.installed);
      openPlugin(installed ? id : remoteSelection(OFFICIAL_REGISTRY, id));
      return true;
    },
    [guideAction.plugins.openInstalled]: () => {
      if (selectedPlugin.value?.installed) return false;
      if (view.value !== 'plugins') { view.value = 'plugins'; return true; }
      if (catalog.value !== 'installed') { catalog.value = 'installed'; return true; }
      const first = behavior.value.plugins.find((plugin) => plugin.installed);
      if (!first || selected.value === first.descriptor.id) return false;
      openPlugin(first.descriptor.id);
      return true;
    },
    [guideAction.plugins.showSettings]: () => {
      const plugin = selectedPlugin.value;
      if (!plugin?.installed || plugin.descriptor.hasSettings !== true || detailsTab.value === 'settings' || detailsTab.value === 'connection') return false;
      detailsTab.value = 'settings';
      return true;
    },
    [guideAction.plugins.showConnection]: () => {
      const plugin = selectedPlugin.value;
      if (pluginSettingsDirty.value) return false;
      if (!plugin?.installed || !plugin.enabled || plugin.descriptor.hasConnectionProbe !== true || detailsTab.value === 'connection') return false;
      detailsTab.value = 'connection';
      return true;
    },
}, guideScope);
onMounted(() => {
  if (hosted) return;
  void packages.initialize();
  if (!exploreCatalog.value) loadRegistryExplore();
});

watch(catalog, openCatalogTab);
watch(exploreCatalog, (on) => { if (!on) loadRegistryExplore(); });

watch(
  () => selectedPlugin.value?.installed,
  (installed) => {
    if (installed === undefined) return;
    const tab: PluginCatalogTab = installed ? 'installed' : 'browse';
    if (catalog.value !== tab && !query.value.trim()) catalog.value = tab;
  },
);

if (!hosted) usePersistentViewState('plugins', () => ({
  view: view.value ?? undefined,
  catalog: catalog.value,
  query: query.value,
  selected: selected.value ?? undefined,
  details: detailsTab.value,
}), [view, catalog, query, selected, detailsTab]);
// The list the processor was opened from may no longer hold it.
watch(activeView, () => { processorSelected.value = null; });
</script>

<template>
  <div
    ref="guideScope"
    :class="PLUGINS_PAGE_CLASSES.shell"
    data-guide-scope="plugins"
    data-guide="plugin-workspace"
  >
    <PluginJobsPanel v-if="!hosted" />
    <p v-else-if="hosted.plugins.error.value" role="alert">{{ hosted.plugins.error.value }}</p>

    <!-- One navigation area: the catalog or processors, or the open item with a way back. -->
    <PluginPreferences
      v-if="preferencesOpen"
      @back="closePreferences"
    />
    <PluginDetails
      v-else-if="detailsOpen && selectedPlugin"
      :key="selectedPlugin.descriptor.id"
      v-model:tab="detailsTab"
      v-model:request="detailsRequest"
      :plugin="selectedPlugin"
      :actions="behavior.actions"
      :action-types="behavior.actionTypes"
      @settings-dirty="pluginSettingsDirty = $event"
      @back="closeDetails"
    />
    <RemotePluginDetails
      v-else-if="detailsOpen && selectedRemote"
      :key="selected ?? ''"
      :registry="selectedRemote.registry"
      :plugin-id="selectedRemote.id"
      @back="closeDetails"
    />
    <ProcessorDetails
      v-else-if="activeView === 'processors' && processorSelected"
      :selected="processorSelected"
      :plugins="behavior.plugins"
      @back="processorSelected = null"
    />
    <PluginCatalog
      v-else
      v-model:tab="panelTab"
      v-model:query="query"
      v-model:remote-query="packages.searchQuery"
      v-model:processor-query="processorQuery"
      data-guide="plugin-catalog"
      :managed="hosted?.plugins.entries.value"
      :plugins="behavior.plugins"
      :action-types="behavior.actionTypes"
      :remote="remoteEntries"
      :updates="updateEntries"
      :searching="packages.searching"
      :search-error="packages.searchError"
      :search-result-query="packages.searchResultQuery"
      :checking-updates="packages.checkingUpdates"
      :marketplace-available="marketplaceAvailable"
      :explore-catalog="exploreCatalog"
      :install-disabled="hosted ? hosted.plugins.busy.value : packages.review.open"
      :rescanning="rescanning"
      :sync-adapter="syncAdapter"
      @install-package="plugins.installPackage()"
      @rescan="rescan"
      @search="search"
      @check-updates="packages.checkUpdates()"
      @update="(id, version) => packages.updatePlugin(id, version)"
      @update-all="packages.updateAll()"
      @refresh-processors="processorsStore.refresh()"
      @preferences="preferencesOpen = true"
      @open="openPlugin"
      @command="runCommand"
    >
      <template v-if="hosted" #group="{ group }">
        <header class="web-plugin-heading">
          <div>
            <h3>{{ group.label }}</h3>
            <p>{{ group.id === 'desktop' ? hosted.copy.value.openDesktop : hosted.copy.value.builtInActions }}</p>
          </div>
          <WebResourceLink resource="download" v-if="group.id === 'desktop'" data-guide="plugins-desktop">
            {{ hosted.copy.value.downloadDesktop }}
          </WebResourceLink>
          <BaseButton v-else-if="router" @click="router.push('/automations')">
            <template #icon><IconFlow /></template>
            {{ t('navigation.automations') }}
          </BaseButton>
        </header>
      </template>
      <template #processors>
        <ProcessorsPanel
          :plugins="behavior.plugins"
          :query="processorQuery"
          @open="processorSelected = $event"
        />
      </template>
    </PluginCatalog>
    <InstallPluginDialog v-if="!hosted" />
  </div>
</template>


