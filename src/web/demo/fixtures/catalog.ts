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

const overlayActionType: ActionTypeDefinition = {
  id: 'event-gateway.overlay-alert', version: 1,
  title: { default: 'Overlays: Show alert', i18key: 'event-gateway.overlay-alert.title' },
  description: { default: 'Publish an alert to overlay widgets connected to the Event Gateway, optionally targeting one document.', i18key: 'event-gateway.overlay-alert.description' },
  tag: 'event-gateway', source: { kind: 'plugin', pluginId: 'tiktools.event-gateway' }, requiredCapabilities: ['events.subscribe'],
  fields: [
    { key: 'text', kind: 'text', label: { default: 'Alert text', i18key: 'event-gateway.overlay-alert.text.label' }, value: '', template: true },
    { key: 'document', kind: 'text', label: { default: 'Target document', i18key: 'event-gateway.overlay-alert.document.label' }, value: '' },
    { key: 'durationMs', kind: 'text', label: { default: 'Duration (ms)', i18key: 'event-gateway.overlay-alert.durationMs.label' }, value: '5000' },
  ],
};

const overlayTemplate = (id: string, trigger: string, text_template: string, titleKey: string, titleDefault: string, descriptionKey: string, descriptionDefault: string) => ({
  templateVersion: 1 as const,
  id: `tiktools.event-gateway/${id}`,
  title: { default: titleDefault, i18key: titleKey },
  description: { default: descriptionDefault, i18key: descriptionKey },
  icon: 'network',
  pluginId: 'tiktools.event-gateway',
  source: { kind: 'plugin', pluginId: 'tiktools.event-gateway' },
  actions: [{ name: 'Show alert', typeId: 'event-gateway.overlay-alert', enabled: false, config: { text: text_template, document: '{{ params.document }}', durationMs: '5000' } }],
  event: { name: titleDefault, trigger, enabled: false, filters: [], cooldownMs: 0, cooldownScope: 'global', runMode: 'all' },
  params: { type: 'object', properties: { document: { type: 'string', title: { default: 'Target document', i18key: `event-gateway.templates.${id}.param.document.title` }, default: '' } } },
});

const overlayContributions = {
  actionTypes: [overlayActionType],
  templates: [
    overlayTemplate('gift-alert', 'live.gift', '{{ event.user.uniqueId }} sent {{ event.data.giftName }}', 'event-gateway.templates.gift-alert.title', 'Gift alert on overlays', 'event-gateway.templates.gift-alert.description', 'Show an overlay alert naming the viewer and the gift every time a gift arrives.'),
    overlayTemplate('follow-alert', 'live.follow', '{{ event.user.uniqueId }} followed!', 'event-gateway.templates.follow-alert.title', 'Follow alert on overlays', 'event-gateway.templates.follow-alert.description', 'Show an overlay alert naming the viewer every time someone follows.'),
  ],
  translations: {
    en: {
      'event-gateway.overlay-alert.title': 'Overlays: Show alert',
      'event-gateway.overlay-alert.description': 'Publish an alert to overlay widgets connected to the Event Gateway, optionally targeting one document.',
      'event-gateway.overlay-alert.text.label': 'Alert text',
      'event-gateway.overlay-alert.document.label': 'Target document',
      'event-gateway.overlay-alert.durationMs.label': 'Duration (ms)',
      'event-gateway.templates.gift-alert.title': 'Gift alert on overlays',
      'event-gateway.templates.gift-alert.description': 'Show an overlay alert naming the viewer and the gift every time a gift arrives.',
      'event-gateway.templates.gift-alert.param.document.title': 'Target document',
      'event-gateway.templates.follow-alert.title': 'Follow alert on overlays',
      'event-gateway.templates.follow-alert.description': 'Show an overlay alert naming the viewer every time someone follows.',
      'event-gateway.templates.follow-alert.param.document.title': 'Target document',
    },
  },
};

export const demoCatalogPlugins: readonly DemoCatalogPlugin[] = [
  {
    id: 'tiktools.event-gateway',
    version: '1.2.0',
    title: 'Event Gateway & Overlays',
    summary: 'Overlay documents, browser sources and event routing for LIVE alerts.',
    publisher: 'TikTools demo publisher',
    categories: ['overlays', 'alerts'],
    permissions: ['overlay.render', 'events.subscribe'],
    capabilities: ['overlay-documents'],
    size: 2_400_000,
    description: 'Simulated overlay integration; no OBS instance or browser source is contacted.',
    descriptor: {
      ...descriptor('tiktools.event-gateway', 'Event Gateway & Overlays', '1.2.0', 'Simulated overlay integration; no OBS instance or browser source is contacted.', ['overlay.render', 'events.subscribe']),
      actionTypeIds: ['event-gateway.overlay-alert'],
      hasSettings: true,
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
