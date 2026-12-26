import { actionTypes, pluginId, templates, translations } from '@tiktools/stage-alerts';
import { overlayAction } from '@tiktools/overlay-sdk';
import type { PluginDescriptor } from '../../../automation/behavior/types.ts';
import type { ActionTypeDefinition } from '../../../automation/behavior/types.ts';

/**
 * Simulated Cloud catalog entries. Everything here is fictional presentation
 * data: no package exists, no download happens and the install lifecycle is a
 * local simulation. Shapes follow the wire contract of `catalog.items` plus
 * the fields `plugins.packages.inspect` needs to build a review preview.
 */
export interface DemoCatalogPlugin {
  readonly id: string;
  readonly version: string;
  readonly title: string;
  readonly summary: string;
  readonly publisher: string;
  readonly categories: readonly string[];
  readonly permissions: readonly string[];
  readonly capabilities: readonly string[];
  readonly size: number;
  readonly description: string;
  /** Descriptor installed into the automation snapshot when the job finishes. */
  readonly descriptor: PluginDescriptor;
  /** Automation surface contributions merged into the snapshot on install,
   * mirroring what the real host stamps from the plugin manifest. */
  readonly contributions?: {
    readonly actionTypes: readonly ActionTypeDefinition[];
    readonly templates: readonly Record<string, unknown>[];
    readonly translations: Record<string, Record<string, string>>;
  };
}

const descriptor = (id: string, name: string, version: string, description: string, permissions: readonly string[]): PluginDescriptor => ({
  id,
  name: { default: name, i18key: `demo.catalog.${id}.name` },
  version,
  description: { default: description, i18key: `demo.catalog.${id}.description` },
  dependency: { default: 'Demo runtime', i18key: 'demo.catalog.runtime' },
  permissions: [...permissions],
  actionTypeIds: [],
  eventTypeIds: [],
  hasSettings: false,
  hasConnectionProbe: false,
});

export const overlayPreviewId = 'demo.overlay-preview';
export const stageVersion = '0.2.0';
export const stageRelease = 'https://github.com/RemakeLive/plugins-example-tiktools/releases/tag/stage-alerts-v' + stageVersion;

export function matchesCatalogQuery(entry: DemoCatalogPlugin, query: string): boolean {
  const terms = [entry.id, entry.title, ...entry.categories];
  if (entry.id === overlayPreviewId) {
    terms.push(pluginId, 'Stage Alerts', 'alertas', 'alertes', '提醒', '通知');
  }
  const index = terms.join(' ').toLowerCase();
  return query.trim().toLowerCase().split(/\s+/).every(word => index.includes(word));
}

// Stamp the simulated plugin identity just as the host stamps the installed
// manifest. Import data and the display adapter only, never the guest entry.
const source = { kind: 'plugin' as const, pluginId: overlayPreviewId };
const overlayContributions = {
  actionTypes: actionTypes.map((action): ActionTypeDefinition => ({
    ...action, source,
    fields: action.fields.map(field => {
      if (field.kind !== 'text') throw new Error('Unsupported Stage action field');
      return { ...field, kind: field.kind };
    }),
  })),
  templates: templates.map(template => ({
    ...template, source, pluginId: overlayPreviewId, id: overlayPreviewId + '/' + template.id,
    actions: template.actions.map(action => ({ ...action, enabled: false })),
    event: { ...template.event, enabled: false, cooldownMs: 0, cooldownScope: 'global', runMode: 'all' },
  })),
  translations,
};

export const demoCatalogPlugins: readonly DemoCatalogPlugin[] = [
  {
    id: overlayPreviewId,
    version: stageVersion,
    title: 'Overlay Preview',
    summary: 'Try Stage Alerts with simulated gifts, follows, chat and ranking winners.',
    publisher: 'TikTools demo publisher',
    categories: ['overlays', 'alerts'],
    permissions: ['overlay.render', 'events.subscribe'],
    capabilities: ['overlay-documents'],
    size: 2_400_000,
    description: 'Simulated overlay integration; no OBS instance or browser source is contacted.',
    descriptor: {
      ...descriptor(overlayPreviewId, 'Overlay Preview', stageVersion, 'Simulated overlay integration; no OBS instance or browser source is contacted.', ['overlay.render', 'events.subscribe']),
      actionTypeIds: [overlayAction],
    },
    contributions: overlayContributions,
  },
  {
    id: 'demo.scene-alerts',
    version: '0.9.2',
    title: 'Scene Alerts',
    summary: 'Fictional animated alert scenes for follows, gifts and shares.',
    publisher: 'TikTools demo publisher',
    categories: ['alerts'],
    permissions: ['events.subscribe'],
    capabilities: [],
    size: 860_000,
    description: 'Simulated alert scenes; rendered with fictional events only.',
    descriptor: descriptor('demo.scene-alerts', 'Scene Alerts', '0.9.2', 'Simulated alert scenes; rendered with fictional events only.', ['events.subscribe']),
  },
  {
    id: 'demo.chat-games',
    version: '2.1.0',
    title: 'Chat Games',
    summary: 'Fictional chat mini-games with points integration.',
    publisher: 'TikTools demo publisher',
    categories: ['games', 'engagement'],
    permissions: ['events.subscribe', 'points.write'],
    capabilities: [],
    size: 1_150_000,
    description: 'Simulated chat games; no real points are awarded.',
    descriptor: descriptor('demo.chat-games', 'Chat Games', '2.1.0', 'Simulated chat games; no real points are awarded.', ['events.subscribe', 'points.write']),
  },
];

/** One catalog wire item in the shape `parseCatalogItem` accepts. */
export function catalogWireItem(plugin: DemoCatalogPlugin): Record<string, unknown> {
  return {
    identity: { kind: 'plugin', id: plugin.id },
    presentation: {
      title: plugin.title,
      summary: plugin.summary,
      publisher: plugin.publisher,
      categories: [...plugin.categories],
    },
    compatibility: { targets: ['linux-x86_64', 'windows-x86_64', 'macos-aarch64'] },
    releaseRef: { type: 'pluginRelease', version: plugin.version, sha256: `demo-${plugin.id}-${plugin.version}` },
    publication: { yanked: false },
  };
}
