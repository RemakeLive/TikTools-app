import { FILTER_OPERATORS } from '@automation/behavior/schema.ts';
import type { HostMessage } from '@shared/messages.ts';
import type { BehaviorSnapshot, LiveAction, LiveEvent } from '@automation/behavior/types.ts';
import { isPlainRecord } from './control-wire.ts';

type Check = (value: unknown) => boolean;
const string = (v: unknown) => typeof v === 'string';
const number = (v: unknown) => typeof v === 'number' && Number.isFinite(v);
const boolean = (v: unknown) => typeof v === 'boolean';
const optional = (check: Check): Check => (v) => v === undefined || check(v);
const nullable = (check: Check): Check => (v) => v === null || check(v);
const list = (check: Check): Check => (v) => Array.isArray(v) && v.every(check);
const dictionary = (check: Check): Check => (v) => isPlainRecord(v) && Object.values(v).every(check);
const oneOf = (...values: unknown[]): Check => (v) => values.includes(v);
function shape(fields: Record<string, Check>): Check {
  const entries = Object.entries(fields);
  return (v) => isPlainRecord(v) && entries.every(([key, check]) => check(v[key]));
}

const strings = list(string);
const text = optional(string);
const localized = shape({ default: string, i18key: text });
const source = (v: unknown) => isPlainRecord(v) && (v.kind === 'builtin' || v.kind === 'plugin' && string(v.pluginId));
// Legacy owner records omit schemaVersion. Keep their source byte-for-byte
// equivalent for the definition digest, while rejecting unknown versions.
function automationRecords(record: typeof shape) {
  const action = record({ schemaVersion: optional(oneOf(1, 2)), id: string, name: string, enabled: boolean, typeId: string, config: isPlainRecord });
  const filter = record({
    path: string, operator: oneOf(...FILTER_OPERATORS),
    value: string, values: optional(strings), quantifier: optional(oneOf('all', 'any')), as: text,
  });
  const event = record({
    schemaVersion: optional(oneOf(1)), id: string, name: string, enabled: boolean, trigger: string, filters: list(filter),
    matchMode: optional(oneOf('and', 'or')), anyOf: optional(list(list(filter))), cooldownMs: number,
    cooldownScope: oneOf('global', 'user'), actionIds: strings, runMode: oneOf('all', 'random'),
  });
  return { action, event };
}
const { action, event } = automationRecords(shape);
// A host push can carry extensions. Portable files can't forward unrecognized fields.
export const portableRecords = automationRecords(fields => {
  const valid = shape(fields);
  return input => isPlainRecord(input) && Object.keys(input).every(key => Object.hasOwn(fields, key)) && valid(input);
});
export const isLiveAction = (v: unknown): v is LiveAction => action(v);
export const isLiveEvent = (v: unknown): v is LiveEvent => event(v);

const plugin = shape({
  installed: boolean, enabled: boolean, available: boolean, running: optional(boolean), unavailableReason: optional(nullable(string)),
  descriptor: shape({
    id: string, name: localized, version: string, description: localized, dependency: localized,
    permissions: strings, actionTypeIds: strings, eventTypeIds: strings,
  }),
});
// Plugin manifests may omit presentation metadata. Built-in actions still
// require both fields and every supplied field must have the correct shape.
const actionFields = {
  id: string, title: localized, source, requiredCapabilities: strings,
  fields: optional(list(isPlainRecord)), configSchema: optional(isPlainRecord), uiHints: optional(isPlainRecord),
};
const builtinAction = shape({ ...actionFields, description: localized, tag: string });
const pluginAction = shape({ ...actionFields, source: shape({ kind: oneOf('plugin'), pluginId: string }),
  description: optional(localized), tag: text });
const actionType: Check = v => builtinAction(v) || pluginAction(v);
const behavior = shape({
  actions: list(action), events: list(event), plugins: list(plugin), actionTypes: list(actionType),
  translations: dictionary(dictionary(string)),
  eventTypes: optional(list(shape({ type: string, title: localized, source, fields: optional(list(isPlainRecord)) }))),
  autocompleteContributions: optional(list(shape({ id: string, pluginId: string, source }))),
  pluginPages: optional(list(shape({ id: string, pluginId: string, title: localized, sections: list(isPlainRecord), source }))),
  pluginUis: optional(list(shape({ pluginId: string, apiVersion: number, mode: string, pages: list(isPlainRecord) }))), hostTemplates: optional(Array.isArray), pluginTemplates: optional(Array.isArray),
  pluginGuides: optional(Array.isArray),
});
export const isBehaviorSnapshot = (v: unknown): v is BehaviorSnapshot => behavior(v);

const viewer = shape({
  uniqueId: string, userId: text, nickname: text, avatarUrl: text, points: number, level: number, isSubscriber: boolean,
  totalChats: number, totalCoins: number, totalLikes: number, totalShares: number, firstSeen: number, lastSeen: number,
});
const creator = shape({
  uniqueId: string, roomId: nullable(string), nickname: nullable(string), avatarUrl: nullable(string),
  title: nullable(string), lastConnected: number, connectCount: number, displayId: text,
});
// Rust emits null for absent origin and error fields on successful runs.
const runText = optional(nullable(string));
const run = shape({
  id: string, at: number, status: oneOf('ok', 'error'), eventId: runText, eventName: runText, actionId: runText,
  actionName: string, summary: string, durationMs: number, test: boolean, logs: strings, error: runText,
  eventSource: optional(oneOf('live', 'sample', 'custom')),
});
const mediaFile = shape({
  referenceVersion: number, path: string, directory: string, name: string, extension: string, sizeBytes: number,
  kind: optional(oneOf('audio', 'video', 'image', 'other')), modifiedAt: optional(number), mimeType: text,
});
const directory = shape({ referenceVersion: number, path: string, name: string });
const selection = (v: unknown) => isPlainRecord(v) && (v.type === 'file' && mediaFile(v.file) || v.type === 'directory' && directory(v.directory));
const port = shape({ name: string, title: string, kind: oneOf('flow', 'data') });
const graph = shape({
  schemaVersion: oneOf(1), id: string, name: string, enabled: boolean,
  nodes: list(shape({ id: string, type: string, version: number, position: shape({ x: number, y: number }), config: isPlainRecord })),
  edges: list(shape({ id: string, kind: oneOf('flow', 'data'), source: string, sourcePort: string, target: string, targetPort: string })),
});
const totals = {
  chats: number, giftEvents: number, gifts: number, diamonds: number, likeEvents: number,
  likes: number, joins: number, follows: number, shares: number, peakViewers: number,
};

// These are decoded JSON pushes. Check each envelope before dispatch, retaining
// unknown extension fields for newer hosts. Topic events and RPC use separate paths.
const pushes = {
  connection: shape({ status: oneOf('connecting', 'connected', 'disconnected'), uniqueId: text, title: text, roomId: text, avatarUrl: text }),
  'live-event': shape({ event: shape({
    kind: oneOf('chat', 'gift', 'like', 'member', 'social', 'subscribe', 'envelope', 'control', 'question', 'room_pin', 'room_notice', 'banner', 'goal_update', 'link_mic'),
    author: string, text: string, nickname: text, avatarUrl: text, emotes: optional(list(shape({ id: string }))),
    giftDetails: optional(shape({ name: string, count: number, diamonds: number })),
  }) }),
  'shell-menu-action': shape({ id: string }),
  'room-stats': shape({ viewers: number, totalUsers: number, topViewers: list(shape({
    rank: number, score: number, delta: number, uniqueId: string, nickname: string, avatarUrl: text, userId: string,
  })) }),
  reconnecting: shape({ attempt: number, delayMs: number }),
  error: shape({ phase: oneOf('connect', 'live'), message: string }),
  'media-selected': shape({ requestId: string, selection: optional(selection), error: text }),
  'points-config': shape({ config: shape({
    currencyName: string, pointsPerCoin: number, pointsPerCoinEnabled: boolean, pointsPerShare: number,
    pointsPerShareEnabled: boolean, pointsPerChat: number, pointsPerChatEnabled: boolean, pointsPerLike: number,
    pointsPerLikeEnabled: boolean, pointsPerFollow: number, pointsPerFollowEnabled: boolean, pointsPerJoin: number,
    pointsPerJoinEnabled: boolean, subBonusMultiplier: number, pointsPerLevel: number,
  }) }),
  leaderboard: shape({ viewers: list(viewer) }),
  'points-awarded': shape({ uniqueId: string, delta: number, totalPoints: number, level: number }),
  'creator-state': shape({ creator: nullable(creator) }),
  'recent-creators': shape({ creators: list(creator) }),
  'app-state': shape({ state: dictionary(string) }),
  'gift-catalog': shape({ gifts: list(shape({ id: string, name: string, diamondCount: number, iconUrl: text })) }),
  'gift-debug': shape({ giftId: text, iconUrl: text, hasIcon: boolean, totalGifts: number }),
  'automation-workflows': shape({ workflows: list(shape({ id: string, name: string, enabled: boolean, graph, createdAt: number, updatedAt: number })) }),
  'automation-node-catalog': shape({ nodes: list(shape({
    type: string, version: number, pluginId: string, title: string, category: string,
    kind: oneOf('trigger', 'condition', 'transform', 'action', 'control'), inputs: list(port), outputs: list(port), configSchema: isPlainRecord,
  })) }),
  'automation-context': shape({ event: nullable(shape({ id: string, type: string, timestamp: number, data: (v) => v !== undefined })), capturedAt: optional(number) }),
  'automation-script-analysis': shape({ analysis: shape({
    nodeId: string, source: string, diagnostics: list(shape({ line: number, column: number, message: string, severity: string })),
    completions: list(shape({ label: string, kind: string })), hover: optional(shape({ detail: string })),
  }) }),
  'automation-error': shape({ message: string }),
  'hotkey-status': shape({ status: shape({ platform: string, session: string,
    backends: list(shape({ backend: string, state: string, detail: string, summary: string, capabilities: optional(dictionary(boolean)) })),
  }) }),
  behavior: shape({ snapshot: behavior }),
  'behavior-runs': shape({ runs: list(run) }),
  'behavior-test-result': shape({ runs: list(run) }),
  'behavior-error': shape({ message: string }),
  'plugin-settings': shape({ id: string, schema: isPlainRecord, uiHints: optional(isPlainRecord), values: isPlainRecord }),
  'plugin-progress': shape({ pluginId: string, state: oneOf('downloading', 'loading', 'ready', 'failed'), progress: optional(number), message: string }),
  'action-options': shape({ source: string, options: list(shape({ value: string, label: string, disabled: optional(boolean), meta: optional(isPlainRecord) })), selected: text, error: text }),
  'plugin-action-result': shape({ actionType: string, ok: boolean, summary: string, logs: strings, durationMs: number, error: text }),
  'plugin-connection-result': shape({ id: string, ok: boolean, latencyMs: number, error: text }),
  'plugin-provision-result': shape({ id: string, ok: boolean, error: text }),
  'plugin-install-result': (v) => isPlainRecord(v) && (v.success === true
    ? string(v.id) && string(v.version) && boolean(v.replaced)
    : v.success === false && oneOf('already-installed', 'invalid-package', 'incompatible', 'io-error', 'unknown')(v.code) && string(v.error)),
  'plugin-uninstall-result': (v) => isPlainRecord(v) && string(v.id) && (v.success === true || v.success === false && string(v.error)),
  'processor-test-result': v => isPlainRecord(v) && string(v.pluginId) && string(v.processorId) &&
    boolean(v.ok) && number(v.durationMs) && text(v.error) &&
    (isPlainRecord(v.result) || (v.ok === false && v.result === null && string(v.error))),
  'processor-status': shape({ processors: list(shape({
    pluginId: string, processorId: string, eventTypes: strings, timeoutMs: number, priority: number,
    status: oneOf('ready', 'disabled', 'unavailable', 'degraded', 'circuit-open'),
    metrics: shape({ calls: number, successes: number, failures: number, timeouts: number, queueTimeouts: number,
      skippedCircuitOpen: number, skippedOverloaded: number, averageLatencyMs: number, maxLatencyMs: number }),
  })) }),
  'analytics-summary': shape({ summary: shape({
    creatorUniqueId: string, startDay: number, endDay: number, totals: shape(totals), days: list(shape({ ...totals, day: number })),
    topViewers: list(shape({ uniqueId: string, chats: number, gifts: number, diamonds: number, likes: number, shares: number, interactions: number, lastSeen: number })),
    sessions: number, hours: list(shape({ ...totals, hour: number })),
    sessionList: list(shape({ ...totals, startedAt: number, endedAt: nullable(number) })),
    audience: shape({ activeViewers: number, newViewers: number }),
  }) }),
} satisfies Record<HostMessage['type'], Check>;

function isPushType(type: unknown): type is HostMessage['type'] {
  return typeof type === 'string' && Object.hasOwn(pushes, type);
}

export function isHostMessage(value: unknown): value is HostMessage {
  return isPlainRecord(value) && isPushType(value.type) && pushes[value.type](value);
}
