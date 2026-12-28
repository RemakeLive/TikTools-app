import { computed, type Ref } from 'vue';
import { useCatalogStore } from '@/entities/catalog/model/catalog-store.ts';
import { catalogPlugins, matchesCatalogQuery, type PluginsPanelTab } from '@/entities/plugin/lib/plugin-catalog.ts';
import type { UpdateInfo } from '@/entities/plugin-package/api/package-types.ts';
import { remoteSelection } from '@/entities/plugin-package/lib/package-format.ts';
import { isGitHubQuery } from '@/entities/plugin-package/lib/github-query.ts';
import { localizedText } from '@/shared/i18n/i18n.ts';
import type { CatalogRow, ManagedPlugin, PluginCatalogProps } from './catalog-types.ts';

export function usePluginCatalogRows(props: Readonly<PluginCatalogProps>, tab: Readonly<Ref<PluginsPanelTab>>, query: Readonly<Ref<string>>) {
  const catalogStore = useCatalogStore();
  const installedCount = computed(() => (props.managed ?? props.plugins).filter((plugin) => plugin.installed).length);
  const pendingUpdates = computed(() => props.updates.filter((entry) => entry.latest && entry.latestStatus === 'approved' && !entry.pinned));
  function updateName(update: UpdateInfo): string {
    const plugin = props.plugins.find((entry) => entry.descriptor.id === update.id);
    return plugin ? localizedText(plugin.descriptor.name) : update.id;
  }

  /** Explore shows the Cloud catalog only when the host serves it. */
  const exploring = computed(() => !props.managed && props.exploreCatalog === true && tab.value === 'browse');
  const installedIds = computed(() => new Set(props.plugins.filter((plugin) => plugin.installed).map((plugin) => plugin.descriptor.id)));
  /** Bundled plugins already listed above the catalog: the catalog does not repeat them. */
  const listedLocally = computed(() => new Set(props.plugins.filter((plugin) => !plugin.installed).map((plugin) => plugin.descriptor.id)));
  const updatesById = computed(() => new Map(props.updates.filter((update) => update.latest && !update.pinned).map((update) => [update.id, update])));

  const rows = computed<CatalogRow[]>(() => {
    if (props.managed) {
      return props.managed
        .filter(entry => (tab.value === 'browse' || entry.installed) &&
          matchesCatalogQuery(query.value, [entry.id, entry.title, entry.summary]))
        .map(entry => ({ key: entry.id, kind: 'managed', entry }));
    }
    if (tab.value === 'updates') {
      const words = query.value.trim().toLowerCase();
      return props.updates
        .filter((update) => !words || `${update.id} ${updateName(update)}`.toLowerCase().includes(words))
        .map((update) => ({
          key: update.id,
          kind: 'update' as const,
          update,
          plugin: props.plugins.find((plugin) => plugin.descriptor.id === update.id),
        }));
    }
    if (exploring.value) {
      // Bundled plugins that are not installed yet stay here; the Cloud catalog lists the rest below them.
      const { type, view, text } = catalogStore.filters;
      if (view === 'mine' || (type !== 'all' && type !== 'plugin')) return [];
      const local = catalogPlugins(props.plugins, 'browse', props.actionTypes, text, localizedText).map((plugin) => ({
        key: plugin.descriptor.id,
        kind: 'local' as const,
        plugin,
        update: updatesById.value.get(plugin.descriptor.id),
      }));
      // GitHub Releases resolution answers through the registry search even on
      // Cloud hosts: while the search text names a repository, its entries join
      // the same rows above the cloud list. Other text never shows stale results.
      if (!isGitHubQuery(text)) return local;
      if (props.searchResultQuery !== text.trim()) return local;
      const known = new Set(props.plugins.map((plugin) => plugin.descriptor.id));
      const remote = props.remote
        .filter((entry) => !known.has(entry.id))
        .map((entry) => ({ key: remoteSelection(entry.registry, entry.id), kind: 'remote' as const, entry }));
      return [...local, ...remote];
    }
    const local = catalogPlugins(props.plugins, tab.value === 'installed' ? 'installed' : 'browse', props.actionTypes, query.value, localizedText).map(
      (plugin) => ({ key: plugin.descriptor.id, kind: 'local' as const, plugin, update: updatesById.value.get(plugin.descriptor.id) }),
    );
    if (tab.value === 'installed') return local;
    const known = new Set(props.plugins.map((plugin) => plugin.descriptor.id));
    const remote = props.remote
      .filter((entry) => !known.has(entry.id))
      .map((entry) => ({ key: remoteSelection(entry.registry, entry.id), kind: 'remote' as const, entry }));
    return [...local, ...remote];
  });


  // Group the filtered rows so a search never leaves an empty header or unrelated actions.
  const groups = computed(() => {
    if (!props.managed) return [{ group: undefined, rows: rows.value }];
    const groups = new Map<string, { group?: ManagedPlugin['group']; rows: CatalogRow[] }>();
    for (const row of rows.value) {
      const group = row.kind === 'managed' ? row.entry.group : undefined;
      const id = group?.id ?? '';
      const section = groups.get(id);
      if (section) section.rows.push(row);
      else groups.set(id, { group, rows: [row] });
    }
    return [...groups.values()];
  });

  return { rows, groups, installedCount, pendingUpdates, exploring, installedIds, listedLocally };
}
