export type PluginRuntime = 'iframe' | 'declarative' | 'native';
export type PluginTarget = 'web' | 'desktop';

export interface WebPluginListing {
  readonly id: string;
  readonly title: string;
  readonly summary: string;
  readonly targets: readonly PluginTarget[];
  readonly runtime: PluginRuntime;
}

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
