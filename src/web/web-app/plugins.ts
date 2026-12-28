import { computed, type Ref } from 'vue';
import type { ManagedPlugin } from '@/widgets/plugin-catalog/model/catalog-types.ts';
import { providers, engineFor } from './inference-plugins.ts';
import type { WebAppCopy } from './copy.ts';

export type PluginRuntime = 'browser' | 'iframe' | 'declarative' | 'native';
export type PluginTarget = 'web' | 'desktop';

export interface WebPluginListing {
  readonly id: string;
  readonly title: (copy: WebAppCopy) => string;
  readonly summary: (copy: WebAppCopy) => string;
  readonly targets: readonly PluginTarget[];
  readonly runtime: PluginRuntime;
}

interface HostedPluginOptions {
  readonly catalog: Readonly<Ref<readonly WebPluginListing[]>>;
  readonly error: Readonly<Ref<string>>;
  readonly busy: Readonly<Ref<boolean>>;
  installed(id: string): boolean;
  readonly copy: Readonly<Ref<WebAppCopy>>;
  install(listing: WebPluginListing): Promise<void>;
  open(id: string): void;
}

export type HostedPlugins = ReturnType<typeof createHostedPlugins>;

export const STAGE_ALERTS_PLUGIN_ID = 'tiktools.stage-alerts';
export const CAPTION_PLUGIN_ID = 'overlay.declarative';

/** Honest web catalog: web plugins can install; desktop plugins stay visible and locked. */
export const WEB_PLUGIN_CATALOG: readonly WebPluginListing[] = [
  {
    id: STAGE_ALERTS_PLUGIN_ID,
    title: copy => copy.stageAlerts,
    summary: copy => copy.stageSummary,
    targets: ['web'],
    runtime: 'iframe',
  },
  ...providers.map((plugin): WebPluginListing => ({
    id: plugin.id, title: () => plugin.name, targets: ['web'], runtime: 'browser',
    summary: copy => copy.inference[engineFor(plugin)],
  })),
  {
    id: CAPTION_PLUGIN_ID,
    title: copy => copy.declarativeTitle,
    summary: copy => copy.captionSummary,
    targets: ['web'],
    runtime: 'declarative',
  },
  {
    id: 'hotkeys',
    title: copy => copy.hotkeysTitle,
    summary: copy => copy.hotkeysSummary,
    targets: ['desktop'],
    runtime: 'native',
  },
  {
    id: 'minecraft',
    title: () => 'Minecraft',
    summary: copy => copy.gameSummary.replace('{mod}', 'CommandAPI'),
    targets: ['desktop'],
    runtime: 'native',
  },
  {
    id: 'peak',
    title: () => 'PEAK',
    summary: copy => copy.gameSummary.replace('{mod}', 'PEAKapi'),
    targets: ['desktop'],
    runtime: 'native',
  },
  {
    id: 'repo.game',
    title: () => 'R.E.P.O.',
    summary: copy => copy.gameSummary.replace('{mod}', 'REPOapi'),
    targets: ['desktop'],
    runtime: 'native',
  },
  {
    id: 'sonora',
    title: () => 'Sonora',
    summary: copy => copy.sonoraSummary,
    targets: ['desktop'],
    runtime: 'native',
  },
  {
    id: 'local-actions',
    title: copy => copy.localActionsTitle,
    summary: copy => copy.localActionsSummary,
    targets: ['desktop'],
    runtime: 'native',
  },
];

export function pluginSupportsWeb(listing: WebPluginListing): boolean {
  return listing.targets.includes('web') && listing.runtime !== 'native';
}

export function pluginInstallable(listing: WebPluginListing): boolean {
  if (!pluginSupportsWeb(listing)) return false;
  if (listing.runtime === 'iframe') return listing.id === STAGE_ALERTS_PLUGIN_ID;
  if (listing.runtime === 'declarative') return listing.id === CAPTION_PLUGIN_ID;
  return listing.runtime === 'browser' && providers.some(plugin => plugin.id === listing.id);
}

/** Project only the actions this host owns into the shared plugin catalog. */
export function createHostedPlugins(host: HostedPluginOptions) {
  const entries = computed<ManagedPlugin[]>(() => {
    const copy = host.copy.value;
    return host.catalog.value.map(entry => {
      const desktopOnly = !pluginSupportsWeb(entry);
      const unsupported = !desktopOnly && !pluginInstallable(entry);
      return {
        id: entry.id,
        title: entry.title(copy),
        summary: entry.summary(copy),
        group: desktopOnly ? { id: 'desktop', label: copy.desktopPlugins } : { id: 'web', label: copy.webPlugins },
        installed: host.installed(entry.id),
        unavailable: desktopOnly ? copy.desktopOnly : unsupported ? copy.overlayFailed : undefined,
      };
    });
  });
  function activate(id: string): void {
    const listing = host.catalog.value.find(entry => entry.id === id);
    if (!listing || !pluginInstallable(listing) || host.busy.value) return;
    if (host.installed(id)) host.open(id);
    else void host.install(listing);
  }
  return { entries, error: host.error, busy: host.busy, activate };
}

export function mergeCatalogTargets(
  local: readonly WebPluginListing[],
  remote: readonly { id: string; targets?: readonly string[] }[],
): WebPluginListing[] {
  return local.map((entry) => {
    // The native registry describes desktop binaries, not these bundled adapters.
    if (entry.runtime === 'browser') return entry;
    const match = remote.find((item) => item.id === entry.id);
    if (!match?.targets?.length) return entry;
    const targets = match.targets.filter((target): target is PluginTarget => target === 'web' || target === 'desktop');
    return targets.length ? { ...entry, targets } : entry;
  });
}
