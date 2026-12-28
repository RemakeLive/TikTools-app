import { computed, type Ref } from 'vue';
import type { ManagedPlugin } from '@/widgets/plugin-catalog/model/catalog-types.ts';
import type { WebAppCopy } from './copy.ts';

export type PluginRuntime = 'iframe' | 'declarative' | 'native';
export type PluginTarget = 'web' | 'desktop';

export interface WebPluginListing {
  readonly id: string;
  readonly title: string;
  readonly summary: string;
  readonly targets: readonly PluginTarget[];
  readonly runtime: PluginRuntime;
}

interface HostedPluginOptions {
  readonly catalog: Readonly<Ref<readonly WebPluginListing[]>>;
  readonly busy: Readonly<Ref<boolean>>;
  readonly installed: Readonly<Ref<boolean>>;
  readonly copy: Readonly<Ref<WebAppCopy>>;
  install(listing: WebPluginListing): Promise<void>;
  open(): void;
}

export type HostedPlugins = ReturnType<typeof createHostedPlugins>;

export const STAGE_ALERTS_PLUGIN_ID = 'tiktools.stage-alerts';

/** Honest web catalog: web plugins can install; desktop plugins stay visible and locked. */
export const WEB_PLUGIN_CATALOG: readonly WebPluginListing[] = [
  {
    id: STAGE_ALERTS_PLUGIN_ID,
    title: 'Stage Alerts',
    summary: 'Browser overlay alerts in a sandboxed iframe.',
    targets: ['web'],
    runtime: 'iframe',
  },
  {
    id: 'overlay.declarative',
    title: 'Declarative overlay',
    summary: 'Declarative overlay document rendered by the cloud player.',
    targets: ['web'],
    runtime: 'declarative',
  },
  {
    id: 'hotkeys',
    title: 'Hotkeys',
    summary: 'Global keyboard shortcuts.',
    targets: ['desktop'],
    runtime: 'native',
  },
  {
    id: 'minecraft',
    title: 'Minecraft',
    summary: 'Local Minecraft integration.',
    targets: ['desktop'],
    runtime: 'native',
  },
  {
    id: 'peak',
    title: 'PEAK',
    summary: 'Local PEAK game integration.',
    targets: ['desktop'],
    runtime: 'native',
  },
  {
    id: 'repo.game',
    title: 'R.E.P.O.',
    summary: 'Local R.E.P.O. game integration.',
    targets: ['desktop'],
    runtime: 'native',
  },
  {
    id: 'sonora',
    title: 'Sonora',
    summary: 'Local audio actions.',
    targets: ['desktop'],
    runtime: 'native',
  },
  {
    id: 'local-actions',
    title: 'Local actions',
    summary: 'Host actions that touch local files and processes.',
    targets: ['desktop'],
    runtime: 'native',
  },
];

export function pluginSupportsWeb(listing: WebPluginListing): boolean {
  return listing.targets.includes('web') && listing.runtime !== 'native';
}

/** Stage Alerts is the only web plugin with a runtime in this limited web app. */
export function pluginInstallable(listing: WebPluginListing): boolean {
  return pluginSupportsWeb(listing) && listing.runtime === 'iframe';
}

/** Project only the actions this host owns into the shared plugin catalog. */
export function createHostedPlugins(host: HostedPluginOptions) {
  const installed = (id: string) => id === STAGE_ALERTS_PLUGIN_ID && host.installed.value;
  const entries = computed<ManagedPlugin[]>(() => {
    const copy = host.copy.value;
    return host.catalog.value.map(entry => {
      const desktopOnly = !pluginSupportsWeb(entry);
      const unsupported = !desktopOnly && !pluginInstallable(entry);
      return {
        id: entry.id,
        title: entry.title,
        summary: unsupported ? copy.declarativeUnavailable : entry.summary,
        installed: installed(entry.id),
        installLabel: copy.install,
        unavailable: desktopOnly ? copy.desktopOnly : unsupported ? copy.declarativeUnavailable : undefined,
      };
    });
  });
  function activate(id: string): void {
    const listing = host.catalog.value.find(entry => entry.id === id);
    if (!listing || !pluginInstallable(listing) || host.busy.value) return;
    if (installed(id)) host.open();
    else void host.install(listing);
  }
  return { entries, busy: host.busy, activate };
}

export function mergeCatalogTargets(
  local: readonly WebPluginListing[],
  remote: readonly { id: string; targets?: readonly string[] }[],
): WebPluginListing[] {
  return local.map((entry) => {
    const match = remote.find((item) => item.id === entry.id);
    if (!match?.targets?.length) return entry;
    const targets = match.targets.filter((target): target is PluginTarget => target === 'web' || target === 'desktop');
    return targets.length ? { ...entry, targets } : entry;
  });
}
