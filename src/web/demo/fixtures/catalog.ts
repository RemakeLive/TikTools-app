import { actionTypes, eventTypes, pluginId, stageManifest, templates, translations } from '@tiktools/stage-alerts';
import { stageVersion, stageDigest, stageSize } from '../alerts/release.ts';
import type { ActionTypeDefinition, PluginDescriptor, PluginEventType } from '../../../automation/behavior/types.ts';

// Stage Alerts uses its published package. Other catalog entries are fixtures.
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
    readonly eventTypes: readonly PluginEventType[];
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

export const overlayPreviewId = pluginId;
export { stageVersion, stageRelease } from '../alerts/release.ts';

export function archiveDigest(entry: DemoCatalogPlugin) {
  return entry.id === pluginId ? stageDigest : `demo-${entry.id}-${entry.version}`;
}

export function matchesCatalogQuery(entry: DemoCatalogPlugin, query: string): boolean {
  const terms = [entry.id, entry.title, ...entry.categories];
  if (entry.id === overlayPreviewId) {
    terms.push('RemakeLive/remakelive-studio-plugins', 'Overlay Preview', 'alertas', 'alertes', '提醒', '通知');
  }
  const index = terms.join(' ').toLowerCase();
  return query.trim().toLowerCase().split(/\s+/).every(word => index.includes(word));
}

// Stamp the plugin identity just as the host stamps the installed
// manifest. Import data and the display adapter only, never the guest entry.
const source = { kind: 'plugin' as const, pluginId: overlayPreviewId };
const overlayContributions = {
  eventTypes: eventTypes.map((event): PluginEventType => ({
    ...event, source,
    fields: event.fields.map(field => {
      const { kind } = field;
      if (kind !== 'text' && kind !== 'number' && kind !== 'boolean') throw new Error('Unsupported Stage event field');
      return { ...field, kind };
    }),
  })),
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
    title: stageManifest.name,
    summary: stageManifest.description,
    publisher: stageManifest.publisher,
    categories: ['overlays', 'alerts'],
    permissions: [],
    capabilities: stageManifest.capabilities,
    size: stageSize,
    description: 'Stage Alerts · Browser session only. Test with simulated events and export your document for desktop.',
    descriptor: {
      ...descriptor(overlayPreviewId, stageManifest.name, stageVersion, stageManifest.description, []),
      actionTypeIds: actionTypes.map(action => action.id),
      eventTypeIds: eventTypes.map(event => event.type),
    },
    contributions: overlayContributions,
  },
  {
    id: 'demo.scene-alerts',
    version: '0.9.2',
    title: 'Scene Alerts',
    summary: 'Fictional animated alert scenes for follows, gifts and shares.',
    publisher: 'RemakeLive Studio demo publisher',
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
    publisher: 'RemakeLive Studio demo publisher',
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
    releaseRef: { type: 'pluginRelease', version: plugin.version, sha256: archiveDigest(plugin) },
    publication: { yanked: false },
  };
}
