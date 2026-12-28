import { normalizeUiDescriptor } from '@plugin-ui/index.ts';
import { projectStageAction, stageManifest } from '@tiktools/stage-alerts';
import { stageAsset } from '../alerts/release.ts';
import { alertFromSignal, defaultAlerts, fromAction, parseSettings, styledAlert, winnerType, type AlertSettings, type StyledAlert } from '../alerts/settings.ts';
import { type OverlaySignal, connectOverlay, overlayAction, overlayEvent, webViewSource } from '@tiktools/overlay-sdk';
import { version } from '@repo/package.json';
import type { BehaviorRun, LiveAction, LiveEvent } from '../../../automation/behavior/types.ts';
import type { AccountPlan } from '@/entities/cloud-account/api/account-types.ts';
import type { AutomationEvent } from '../../../automation/types.ts';
import { EVENT_CATALOG, isBuiltinEventInput } from '@automation/contracts/events.ts';
import { sampleEventForType } from '@automation/event-registry.ts';
import { applyChatCommandFields } from '@automation/behavior/chat-command.ts';
import { MAX_ANYOF_GROUP_FILTERS, MAX_ANYOF_GROUPS } from '@automation/behavior/filter-simulation.ts';
import { customInput, indexDemoRules, matchDemoRule, pinSample, requireCurrentTrigger } from './automation-events.ts';
import { renderTemplate } from '../../../automation/behavior/templates.ts';
import { isLegacyLiveTrigger, TIKTOK_PROVIDER_ID } from '@automation/live-topics.ts';
import type { AnalyticsTotals, UiEvent } from '../../../shared/messages.ts';
import type { RequestMetadata, ResourceVersion } from '@/shared/api/control-contracts.ts';
import type { RuntimeVariable } from '@/entities/runtime-global/lib/runtime-variable.ts';
import { isRuntimeVariable, variableText } from '@/entities/runtime-global/lib/runtime-variable.ts';
import type { ScenarioId, DemoLocale } from '../scenarios.ts';
import { scenarioState, DEMO_AT } from '../fixtures/scenario-state.ts';
import { archiveDigest, demoCatalogPlugins, catalogWireItem, matchesCatalogQuery, overlayPreviewId } from '../fixtures/catalog.ts';
import { demoManagerProfile } from '../fixtures/manager-profile.ts';
import { demoActivity, demoRooms, firstActivityData, DEMO_ACTIVITY_LENGTH } from '../fixtures/audience.ts';
import { createDemoTransport, demoMethod, DemoRpcError, objectParams, stringParam, type DemoMethod } from './transport.ts';
import { openLiveRelay, LIVE_RELAY_API_URL, type LiveRelaySession } from './live-relay.ts';
import { fetchLiveDiscoveryPage } from './live-discovery.ts';
// Type-only: the decoder itself is lazy-loaded by live-relay.ts and
// never becomes part of the deterministic demo bundle.
import type { LiveEvent as RelayLiveEvent } from '@remakelive/ttl-live-events/types';
import { demoLimits, demoTiming } from '../contract.ts';
import type { ConnectionCase } from '../frame-messages.ts';

const clone = <T>(value: T): T => structuredClone(value);
const bounded = (value: unknown, name: string, max = 512) => stringParam(value, name, max);
const fail = (message: string): never => { throw new DemoRpcError('demo_unsupported', message); };
const safeNumber = (value: unknown, fallback = 0) => typeof value === 'number' && Number.isFinite(value) ? Math.max(-10000, Math.min(10000, value)) : fallback;
const isObject = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value);
const isLiveAction = (value: unknown): value is LiveAction =>
  isObject(value) && (value.schemaVersion === 1 || value.schemaVersion === 2) && typeof value.id === 'string' &&
  typeof value.name === 'string' && typeof value.typeId === 'string' && typeof value.enabled === 'boolean' && isObject(value.config);
type DemoMatch = NonNullable<ReturnType<typeof matchDemoRule>>;
type EventSource = NonNullable<BehaviorRun['eventSource']>;
const isFilters = (value: unknown) => Array.isArray(value) && value.length <= MAX_ANYOF_GROUP_FILTERS
  && value.every(filter => isObject(filter) && typeof filter.path === 'string' && filter.path.trim());
const isLiveEvent = (value: unknown): value is LiveEvent =>
  isObject(value) && value.schemaVersion === 1 && typeof value.id === 'string' && typeof value.name === 'string' &&
  typeof value.enabled === 'boolean' && typeof value.trigger === 'string' && isFilters(value.filters) &&
  (value.anyOf === undefined || (Array.isArray(value.anyOf) && value.anyOf.length <= MAX_ANYOF_GROUPS &&
    value.anyOf.every(group => Array.isArray(group) && group.length > 0 && isFilters(group)))) &&
  typeof value.cooldownMs === 'number' && (value.cooldownScope === 'global' || value.cooldownScope === 'user') &&
  Array.isArray(value.actionIds) && value.actionIds.length <= 16 && value.actionIds.every((id) => typeof id === 'string') && (value.runMode === 'all' || value.runMode === 'random');
const asLiveRecord = (record: unknown, kind: 'action' | 'event'): LiveAction | LiveEvent => {
  if (isObject(record)) {
    if (kind === 'action') {
      if (isLiveAction(record)) return record;
    } else if (isLiveEvent(record)) {
      if (record.enabled) requireCurrentTrigger(record.trigger);
      return record;
    }
  }
  throw new DemoRpcError('invalid_params', 'Invalid automation record.');
};

/** Deliberately explicit host: supported methods mutate bounded memory, never execute external effects. */
export type DemoOverlayAlert = StyledAlert;
export interface DemoHostOptions {
  liveRelay?: boolean;
  startSignedOut?: boolean;
  loadStage?: () => Promise<string>;
  onOverlayAlert?: (alert: DemoOverlayAlert, manual: boolean) => void;
  onSignal?: (signal: OverlaySignal) => void;
  onPlaybackAlert?: (alert: StyledAlert) => void;
}

export function createDemoHost(scenario: ScenarioId, locale: DemoLocale = 'en', options: DemoHostOptions = {}) {
  const { state, snapshot } = scenarioState(scenario);
  const methods: Record<string, DemoMethod> = {};
  const versions = new Map<string, string>();
  const committed = new Set<string>();
  const cooldowns = new Map<string, number>();
  let ticks = 0;
  let paused = true;
  let disposed = false;
  let signedIn = !options.startSignedOut;
  let logError = false;
  let connectionExample: { kind: ConnectionCase; message: string } = { kind: 'normal', message: '' };
  let runSequence = 0;
  let manualSequence = 0;
  const lastActivity = new Map<string, AutomationEvent>();
  // Invalidate on rule writes and rebuild once on demand, even after a batch.
  // Actions are resolved separately at execution time.
  let ruleIndex: ReturnType<typeof indexDemoRules> | undefined;
  function activeRules(type: string) {
    ruleIndex ??= indexDemoRules(snapshot.events);
    return ruleIndex.get(type) ?? [];
  }
  let syntheticConnection = state.liveStatus.connected;
  let connectionSequence = 0;
  let syntheticCreator = state.liveStatus.uniqueId ?? 'demo_creator';
  let syntheticRoom = state.liveStatus.roomId ?? 'demo-room';
  const creatorIdentity = () => ({ uniqueId: syntheticCreator, roomId: syntheticRoom });
  const sum = (key: string) => state.leaderboard.reduce((total, viewer) => total + safeNumber(viewer[key]), 0);
  const totals: AnalyticsTotals = { chats: sum('totalChats'), giftEvents: state.leaderboard.length, gifts: sum('totalCoins'), diamonds: sum('totalCoins'), likeEvents: state.leaderboard.length, likes: sum('totalLikes'), joins: state.leaderboard.length, follows: 2, shares: sum('totalShares'), peakViewers: state.leaderboard.length };
  const sessionLikes = new Map<string, number>();
  const board = () => [...state.leaderboard].sort((left, right) => Number(right.points) - Number(left.points));
  const resource = (kind: string, id: string): ResourceVersion => ({ kind: 'automation', scope: kind, id, revision: versions.get(`${kind}:${id}`) ?? (rows(kind).some((r) => r.id === id) ? '1' : '0') });
  function rows(kind: string): Array<LiveAction | LiveEvent> {
    if (kind !== 'action' && kind !== 'event') throw new DemoRpcError('invalid_params', 'Expected action or event.');
    return kind === 'action' ? snapshot.actions : snapshot.events;
  }
  function checkEnablement(kind: string, row: LiveAction | LiveEvent, enabled: boolean) {
    if (enabled && kind === 'event' && 'trigger' in row) requireCurrentTrigger(row.trigger);
  }
  function trace(name: string, p: Record<string, unknown>): void {
    if (disposed) throw new DemoRpcError('transport', 'Demo disposed.');
    // Keep a bounded diagnostic trace without retaining visitor source,
    // credentials or megabyte-sized request objects after dispatch.
    state.calls.push({ method: name, params: { bytes: new TextEncoder().encode(JSON.stringify(p)).length } });
    if (state.calls.length > 160) state.calls.shift();
  }
  function add<R>(name: string, run: (p: Record<string, unknown>, meta?: RequestMetadata) => R, destructive = false) {
    methods[name] = demoMethod(name, objectParams, (p, meta) => {
      trace(name, p);
      const result = clone(run(p, meta));
      committed.add(name);
      return { result };
    }, destructive);
  }
  function addAsync<R>(name: string, run: (p: Record<string, unknown>, meta?: RequestMetadata) => Promise<R>, destructive = false) {
    methods[name] = demoMethod(name, objectParams, async (p, meta) => {
      trace(name, p);
      const result = clone(await run(p, meta));
      committed.add(name);
      return { result };
    }, destructive);
  }
  const status = () => ({ origin: null, state: signedIn ? 'signed-in' : 'signed-out', accountId: signedIn ? 'demo-account' : null, displayName: 'Demo', persistence: 'memory-only', error: null });
  const syncStatus = () => ({ enabled: state.sync.enabled, signedIn, syncing: false, pending: state.variableComparisons.length, conflicts: [], lastSyncedAt: state.sync.lastSyncedAt ?? null, lastError: null });
  add('system.info', () => ({ name: 'tiktools-demo', version, features: { persistence: false }, demo: true }));
  add('system.health', () => ({ liveIngress: { received: ticks, decoded: ticks, accepted: ticks, processed: ticks, effects: { queued: 0, dropped: 0 } }, liveDedup: { duplicates: 0 }, liveTotals: { unknownMethods: {} } }));
  add('app.state.get', (p) => ({ state: Object.fromEntries(Object.entries(state.appState).filter(([key]) => !Array.isArray(p.keys) || p.keys.includes(key))) }));
  add('app.state.set', (p) => { const key = bounded(p.key, 'key'); const value = bounded(p.value, 'value', 262144); if ((!Object.hasOwn(state.appState, key) && Object.keys(state.appState).length >= 128) || new TextEncoder().encode(JSON.stringify({ ...state.appState, [key]: value })).length > 512 * 1024) fail('Demo storage is full.'); Object.defineProperty(state.appState, key, { value, enumerable: true, configurable: true, writable: true }); return { ok: true }; }, true);
  const updateStatus = () => ({ currentVersion: version, availableVersion: null, channel: 'stable', state: 'idle', installationType: 'development', installSupported: false, checkSupported: false, downloadedBytes: 0, totalBytes: null, progress: null, releaseNotes: null, lastChecked: null, error: null });
  add('app.update.status', updateStatus);
  add('app.update.preferences.get', () => ({ channel: 'stable', automaticChecks: false, notifications: false, lastChecked: 0, lastAttempt: 0 }));
  add('app.update.check', () => fail('The public demo does not contact update feeds.'));
  add('app.update.install', () => fail('Installation requires the desktop application.'));
  add('automation.library.snapshot', () => { throw new DemoRpcError('capability_unavailable', 'The demo uses the memory host.'); });
  methods['automation.snapshot'] = demoMethod('Read the simulated automation snapshot', objectParams, () => ({ result: clone(snapshot), meta: { resourceVersions: [...snapshot.actions.map((r) => resource('action', r.id)), ...snapshot.events.map((r) => resource('event', r.id))] } }));
  methods['automation.get'] = demoMethod('Read an automation record', objectParams, (p) => {
    const kind = bounded(p.kind ?? 'event', 'kind'); const id = bounded(p.id, 'id'); const row = rows(kind).find((r) => r.id === id);
    if (!row) throw new DemoRpcError('automation_not_found', 'Record does not exist.');
    return { result: clone(row), meta: { resourceVersions: [resource(kind, id)] } };
  });
  for (const operation of ['create', 'update', 'delete', 'enable', 'disable'] as const) methods[`automation.${operation}`] = demoMethod(`Simulate automation ${operation}`, objectParams, (p, meta) => {
    const kind = bounded(p.kind ?? 'event', 'kind'); const record = operation === 'create' || operation === 'update' ? objectParams(p.record) : undefined;
    const id = bounded(p.id ?? record?.id, 'id'); const list = rows(kind); const recordKind: 'action' | 'event' = kind === 'action' ? 'action' : 'event'; const index = list.findIndex((r) => r.id === id); const before = resource(kind, id);
    if (record && record.id !== id) throw new DemoRpcError('invalid_params', 'The record identity must match the requested identity.');
    if (record && new TextEncoder().encode(JSON.stringify(record)).length > 8192) throw new DemoRpcError('too_large', 'Demo record exceeds its byte limit.');
    if (!versions.has(`${kind}:${id}`) && versions.size >= 512) fail('Demo revision limit reached; reset the scenario.');
    if (meta?.expectedRevision !== undefined && meta.expectedRevision !== before.revision) throw new DemoRpcError('revision_conflict', 'Record changed; reload the comparison.', { resourceVersions: [before] });
    if (operation === 'create' ? index >= 0 : index < 0) throw new DemoRpcError('revision_conflict', 'Record existence changed.');
    if (list.length >= 100 && operation === 'create') fail('Demo record limit reached.');
    if (record && (typeof record.name !== 'string' || record.name.length > 200 || (kind === 'action' ? typeof record.typeId !== 'string' || !record.config : typeof record.trigger !== 'string' || !Array.isArray(record.actionIds) || !Array.isArray(record.filters)))) throw new DemoRpcError('invalid_params', 'Invalid automation record.');
    if (operation === 'delete') { list.splice(index, 1); if (kind === 'action') for (const event of snapshot.events) event.actionIds = event.actionIds.filter((v) => v !== id); }
    else if (operation === 'create') list.push(clone(asLiveRecord(record, recordKind)));
    else if (operation === 'update') list[index] = clone(asLiveRecord(record, recordKind));
    else {
      const target = list[index];
      if (target !== undefined) {
        const enabled = operation === 'enable';
        checkEnablement(kind, target, enabled);
        target.enabled = enabled;
      }
    }
    if (kind === 'event') ruleIndex = undefined;
    versions.set(`${kind}:${id}`, String(BigInt(before.revision) + 1n));
    committed.add(`automation.${operation}`);
    return { result: operation === 'delete' ? { id, deleted: true } : clone(list.find((r) => r.id === id)), meta: { resourceVersions: [resource(kind, id)], ...(meta?.commandId ? { command: { commandId: meta.commandId, state: 'succeeded' as const, committedAt: DEMO_AT + ticks } } : {}) } };
  }, true);
  add('automation.runs', () => ({ runs: state.automationRuns }));
  function winnerEvent(winnerId: string, winnerScore: number): AutomationEvent {
    return {
      id: `demo-winner-${ticks}`, type: winnerType, timestamp: DEMO_AT + ticks * demoTiming.tickMs,
      creator: creatorIdentity(), connectionId: syntheticConnection ? state.liveStatus.connectionId : null,
      data: {
        creatorId: syntheticCreator, roomId: syntheticRoom, competitionId: 'demo-coins',
        rankingId: 'demo-coins', generation: Math.max(1, Math.ceil(ticks / DEMO_ACTIVITY_LENGTH)),
        selectionMode: 'highest_score', winnerId, winnerScore,
      },
    };
  }
  function manualInput(type: string, custom: unknown, rule?: LiveEvent): { event: AutomationEvent; source: EventSource } {
    requireCurrentTrigger(type);
    const id = `demo-test-${++manualSequence}`;
    const timestamp = DEMO_AT + ticks * demoTiming.tickMs;
    const extension = snapshot.eventTypes?.find(item => item.type === type);
    const builtin = EVENT_CATALOG.find(entry => entry.v1 && entry.id === type);
    if (!extension && !builtin) {
      throw new DemoRpcError('demo_unsupported', 'This trigger has no simulated event.');
    }
    if (custom !== undefined) return { event: customInput(sampleEventForType(type).type, custom, id, timestamp), source: 'custom' };
    const previous = lastActivity.get(type);
    if (previous && (!rule || matchDemoRule(rule, previous))) {
      return { event: { ...previous, id, timestamp }, source: 'live' };
    }
    if (type === winnerType) return { event: { ...winnerEvent('Luna', 42), id }, source: 'sample' };
    const sample = sampleEventForType(type);
    const data = firstActivityData(type, locale);
    const event: AutomationEvent = {
      id, timestamp, type: sample.type,
      user: sample.user ? { ...sample.user, uniqueId: 'luna', nickname: 'Luna' } : null,
      data: data ? { ...data, msgId: id } : clone(extension?.sample ?? sample.data),
      creator: creatorIdentity(), connectionId: syntheticConnection ? state.liveStatus.connectionId : null,
      ...(builtin?.id.startsWith('live.') ? { platform: TIKTOK_PROVIDER_ID } : {}),
    };
    return { event, source: 'sample' };
  }
  function runAction(
    action: LiveAction, eventId: string | undefined, test: boolean, event: AutomationEvent,
    source: EventSource, captures?: Record<string, string>,
  ): BehaviorRun {
    if (runSequence >= 10000) fail('Demo execution limit reached; reset the scenario.');
    const overlay = overlayInstalled() && action.typeId === overlayAction;
    const renderDemoText = (template: string) => template.replace(/\{\{\s*([^}]+?)\s*\}\}/g, (placeholder, rawPath: string) => {
      const path = rawPath.trim();
      if (!path.startsWith('globals.')) return renderTemplate(placeholder, event, captures);
      const name = path.slice(8); const value = Object.hasOwn(state.typedGlobals, name) ? state.typedGlobals[name] : undefined;
      return value ? value.type === 'secret' ? '••••••••' : variableText(value) : '';
    });
    let styled: StyledAlert | undefined;
    let projectionError: string | undefined;
    if (overlay && !logError && options.onOverlayAlert) {
      try {
        // Use the released guest's pure display adapter without invoking the guest.
        const alert = projectStageAction(action.config, { ...event, match: captures });
        const settings = savedAlerts ?? initialAlerts;
        styled = fromAction({ ...settings, document: alert.document }, alert);
      } catch (error) {
        projectionError = error instanceof Error ? error.message : 'Invalid Stage alert.';
      }
      if (styled) options.onOverlayAlert(styled, test);
    }
    const log = action.typeId === 'core.log';
    const ok = (log && !logError) || styled !== undefined;
    const summary = action.typeId === overlayAction && !overlay ? 'Enable Stage Alerts in Plugins to run this action.'
      : log && logError ? 'Demo: simulated action failure. Disable the failure simulation to retry.'
      : log ? renderDemoText(bounded(action.config.message ?? 'Demo log', 'message', 2000))
      : styled?.text ?? projectionError ?? 'Demo: external effects and scripts are unavailable.';
    const run: BehaviorRun = { id: `demo-run-${++runSequence}`, at: DEMO_AT + ticks * demoTiming.tickMs, status: ok ? 'ok' : 'error', actionId: action.id, actionName: action.name, eventId, summary, durationMs: 1, test, logs: [summary], ...(ok ? {} : { error: summary }), eventSource: source, eventName: event.type, eventData: event.data };
    state.automationRuns.push({ ...run }); if (state.automationRuns.length > 60) state.automationRuns.shift(); return run;
  }
  function runRule(rule: LiveEvent, match: DemoMatch, source: EventSource, test: boolean) {
    const actions = rule.actionIds.flatMap(id => {
      const action = snapshot.actions.find(item => item.id === id && item.enabled);
      return action ? [action] : [];
    });
    const index = ticks % Math.max(1, actions.length);
    const selected = rule.runMode === 'random' ? actions.slice(index, index + 1) : actions;
    return selected.map(action => {
      const run = runAction(action, rule.id, test, match.event, source, match.captures);
      if (!test) wire.emitTopic('automation.run.completed', { run });
      return run;
    });
  }
  function manualRule(record: LiveEvent, custom: unknown, fire: boolean) {
    const { event, source } = manualInput(record.trigger, custom, record);
    const pinned = source === 'sample' ? pinSample(record, event) : [];
    pinned.push(...applyChatCommandFields(event, source === 'sample' ? record : undefined));
    const draft = matchDemoRule(record, event);
    const matches: { rule: LiveEvent; match: DemoMatch }[] = [];
    if (fire) {
      for (const saved of activeRules(event.type)) {
        if (saved.id === record.id) continue;
        const match = matchDemoRule(saved, event);
        if (match) matches.push({ rule: saved, match });
      }
    }
    if (draft) matches.push({ rule: record, match: draft });
    const runs = matches.flatMap(({ rule, match }) => runRule(rule, match, source, true));
    const error = !matches.length ? 'No event matched these filters.'
      : !runs.length ? 'Choose an enabled action.' : runs.find(run => run.error)?.error;
    const summary = error ?? runs.map(run => run.summary).join(' · ').slice(0, 2000);
    const result = {
      status: error ? 'error' : 'ok', summary, eventSource: source, eventData: event.data,
      durationMs: runs.length, pinned, ...(error ? { error } : {}),
    };
    if (fire) return { ...result, trigger: record.trigger, matched: matches.length, draftMatched: !!draft };
    return {
      ...result, id: event.id, at: event.timestamp, eventName: record.trigger, actionName: record.name,
      test: true, logs: runs.flatMap(run => run.logs),
    };
  }
  add('automation.test', (p) => {
    requireCurrentTrigger(p.trigger);
    const record = objectParams(p.record);
    if (p.kind === 'action') {
      if (!isLiveAction(record)) throw new DemoRpcError('invalid_params', 'Invalid action record.');
      const { event, source } = manualInput(typeof p.trigger === 'string' ? p.trigger : 'live.chat', p.event);
      applyChatCommandFields(event);
      return runAction(record, undefined, true, event, source);
    }
    if (!isLiveEvent(record)) throw new DemoRpcError('invalid_params', 'Invalid event record.');
    return manualRule(record, p.event, false);
  });
  add('automation.fire', (p) => {
    requireCurrentTrigger(p.trigger);
    const record = objectParams(p.record);
    if (!isLiveEvent(record)) return fail('Invalid event record.');
    return manualRule(record, p.event, true);
  });
  add('automation.script.analyze', () => fail('Visitor code is never analyzed or executed in this demo.'));
  let relaySession: LiveRelaySession | null = null;
  let relayGeneration = 0;
  const closeRelaySession = (): void => {
    relayGeneration += 1;
    const session = relaySession;
    relaySession = null;
    session?.close();
  };
  // Real-live event adaptation: upstream normalized events become the same
  // topics the simulated playback emits, so the feed, rankings and viewer
  // statistics render real activity without any UI branch. Points and
  // automations stay simulated: real viewers have no demo leaderboard rows.
  let relayCursor = 0;
  const relayLikes = new Map<string, { total: number; uniqueId: string; nickname: string; userId: string; avatarUrl?: string }>();
  const relayViewerLabel = (user: { uniqueId: string; nickname: string }): string => user.uniqueId || user.nickname || 'unknown';
  function emitRelayEvents(events: RelayLiveEvent[], creatorId: string): void {
    if (disposed) return;
    const roomId = state.liveStatus.roomId ?? 'demo-room';
    let likesChanged = false;
    for (const item of events) {
      if (item.type === 'unknown') continue;
      if (item.type === 'roomUser') {
        wire.emitTopic('room.stats', {
          creatorId, roomId,
          viewers: item.viewers,
          totalUsers: item.totalUser,
          topViewers: item.topViewers.map((viewer) => ({
            rank: viewer.rank, score: viewer.score, delta: viewer.delta,
            uniqueId: relayViewerLabel(viewer.user), nickname: viewer.user.nickname, userId: viewer.user.userId,
            ...(viewer.user.avatarUrl ? { avatarUrl: viewer.user.avatarUrl } : {}),
          })),
        });
        continue;
      }
      if (item.type === 'social' && item.action !== 1 && item.action !== 3) continue;
      relayCursor += 1;
      const user = item.user;
      const author = relayViewerLabel(user);
      const event: UiEvent = {
        kind: 'chat', author, nickname: user.nickname, text: '',
        ...(user.avatarUrl ? { avatarUrl: user.avatarUrl } : {}),
        msgId: item.msgId, correlationId: item.msgId, feedCursor: relayCursor,
        roomId, creatorId, isHistory: item.isHistory === true,
      };
      if (item.type === 'chat') {
        event.text = item.comment;
        event.sourceType = 'live.chat';
        if (item.emotes?.length) event.emotes = item.emotes;
      } else if (item.type === 'emoteChat') {
        event.sourceType = 'live.chat';
        if (item.emotes?.length) event.emotes = item.emotes;
      } else if (item.type === 'gift') {
        event.kind = 'gift';
        event.text = item.giftName;
        event.i18nKey = 'giftSent';
        event.sourceType = 'live.gift';
        event.giftDetails = {
          giftId: item.giftId, name: item.giftName, count: item.repeatCount,
          diamonds: item.diamondCount * item.repeatCount,
          ...(item.giftIconUrl ? { imageUrl: item.giftIconUrl } : {}),
          groupId: item.groupId, repeatEnd: item.repeatEnd, streakable: item.streakable === true,
        };
      } else if (item.type === 'like') {
        event.kind = 'like';
        event.text = `${item.count} likes`;
        event.i18nKey = 'likeSent';
        event.sourceType = 'live.like';
        event.likeCount = item.count;
        const key = user.userId || author;
        const previous = relayLikes.get(key)?.total ?? 0;
        event.likeUserTotal = previous + item.count;
        event.likeViewerKey = key;
        relayLikes.set(key, { total: event.likeUserTotal, uniqueId: author, nickname: user.nickname, userId: user.userId, ...(user.avatarUrl ? { avatarUrl: user.avatarUrl } : {}) });
        likesChanged = true;
      } else if (item.type === 'member') {
        event.kind = 'member';
        event.text = 'Joined the LIVE';
        event.i18nKey = 'joinedLive';
        event.sourceType = 'live.join';
      } else if (item.type === 'social') {
        event.kind = 'social';
        event.text = item.action === 1 ? 'Followed the creator' : 'Shared the LIVE';
        event.i18nKey = item.action === 1 ? 'followedCreator' : 'sharedLive';
        event.sourceType = item.action === 1 ? 'live.follow' : 'live.share';
      } else continue;
      wire.emitTopic('live.ui-event', { event, cursor: relayCursor, sequence: relayCursor });
    }
    if (likesChanged) {
      const leaders = [...relayLikes.values()]
        .sort((left, right) => right.total - left.total)
        .slice(0, 10)
        .map((viewer, index) => ({
          rank: index + 1, score: viewer.total, uniqueId: viewer.uniqueId,
          nickname: viewer.nickname, userId: viewer.userId,
          ...(viewer.avatarUrl ? { avatarUrl: viewer.avatarUrl } : {}),
        }));
      wire.emitTopic('live.likes-ranking', { creatorId, roomId, leaders });
    }
  }
  add('live.status', () => state.liveStatus);
  addAsync('live.connect', async (p) => {
    const uniqueId = bounded(p.uniqueId ?? 'demo_creator', 'uniqueId', 64);
    lastActivity.clear();
    if (connectionExample.kind !== 'normal') {
      closeRelaySession();
      syntheticConnection = false;
      state.liveStatus.connected = false;
      wire.emitTopic('live.error', { phase: connectionExample.kind, message: connectionExample.message });
      throw new DemoRpcError(connectionExample.kind === 'offline' ? 'creator_offline' : 'authentication_required', connectionExample.message);
    }
    if (!options.liveRelay || uniqueId === 'demo_creator') {
      closeRelaySession();
      if (uniqueId !== syntheticCreator) {
        syntheticCreator = uniqueId;
        syntheticRoom = uniqueId === 'demo_creator' ? 'demo-room' : `demo-room-${uniqueId}`;
        sessionLikes.clear();
        // Retained journal entries belong to the old room. Cursor and event
        // sequences remain monotonic, so reconnects cannot replay effects.
        state.feedJournal = [];
      }
      syntheticConnection = true;
      state.liveStatus = { connected: true, uniqueId, roomId: syntheticRoom, connectionId: `demo-connection-${++connectionSequence}`, native: false };
      const previous = state.recentCreators.find(creator => creator.uniqueId === uniqueId);
      const creator = { ...creatorIdentity(), nickname: uniqueId === 'demo_creator' ? 'Demo Creator' : uniqueId, avatarUrl: null, title: 'Fictional LIVE', lastConnected: DEMO_AT + ticks * demoTiming.tickMs, connectCount: Number(previous?.connectCount ?? 0) + 1 };
      state.creator = creator;
      state.recentCreators = [creator, ...state.recentCreators.filter(item => item.uniqueId !== uniqueId)].slice(0, 10);
      wire.emitTopic('creator.changed', { uniqueId });
      wire.emitTopic('live.connected', state.liveStatus);
      return state.liveStatus;
    }
    if (typeof p.sessionCookie === 'string' && p.sessionCookie.trim()) {
      throw new DemoRpcError('authentication_required', 'The public browser demo only supports guest LIVE access; do not enter a session cookie.');
    }
    closeRelaySession();
    syntheticConnection = false;
    state.liveStatus.connected = false;
    relayLikes.clear();
    const generation = relayGeneration;
    const session = await openLiveRelay(uniqueId, LIVE_RELAY_API_URL, {
      onEvents: (events) => {
        if (!disposed && generation === relayGeneration) emitRelayEvents(events, uniqueId);
      },
    });
    if (disposed || generation !== relayGeneration) {
      session.close();
      throw new DemoRpcError('superseded', 'The LIVE connection was replaced before it finished opening.');
    }
    // The real relay uses a different journal and room identity, even when
    // a visitor typed a handle previously used in the fictional scenario.
    state.feedJournal = [];
    sessionLikes.clear();
    relaySession = session;
    session.setCloseHandler((code, reason) => {
      if (relaySession !== session) return;
      relaySession = null;
      state.liveStatus.connected = false;
      wire.emitTopic('live.disconnected', { code, reason });
    });
    state.liveStatus = { connected: true, uniqueId, roomId: session.roomId, connectionId: `relay-${session.roomId}`, native: false };
    wire.emitTopic('live.connected', state.liveStatus);
    if (session.snapshot) {
      wire.emitTopic('room.stats', {
        creatorId: uniqueId, roomId: session.roomId,
        viewers: session.snapshot.viewers,
        totalUsers: session.snapshot.totalUsers,
        topViewers: [],
      });
      if (session.snapshot.gifts.length > 0) wire.emitTopic('gifts.catalog', { gifts: session.snapshot.gifts });
    }
    return state.liveStatus;
  });
  add('live.disconnect', () => { lastActivity.clear(); closeRelaySession(); syntheticConnection = false; state.liveStatus.connected = false; wire.emitTopic('live.disconnected', {}); return state.liveStatus; });
  // Explore panel pagination threads the worker's opaque server cursor through
  // the numeric offset contract: the offset's value is only a key the client
  // echoes back, never an arithmetic position.
  const channelCursors = new Map<string, string>();
  addAsync('live.channels', async (p) => {
    const keyword = typeof p.keyword === 'string' ? p.keyword.trim() : '';
    const offset = typeof p.offset === 'number' && Number.isInteger(p.offset) && p.offset > 0 ? p.offset : 0;
    if (!options.liveRelay) {
      const rooms = demoRooms(keyword);
      const limit = typeof p.limit === 'number' && Number.isInteger(p.limit) && p.limit > 0 ? p.limit : rooms.length;
      const nextOffset = offset + limit < rooms.length ? offset + limit : null;
      return { rooms: rooms.slice(offset, offset + limit), nextOffset, fetchedAt: DEMO_AT, source: 'demo' };
    }
    const cursor = offset === 0 ? null : channelCursors.get(`${keyword}::${offset}`) ?? null;
    if (offset > 0 && cursor === null) {
      // A continuation the host never issued — a reset landed mid-pagination,
      // or the client jumped — ends the list gracefully instead of erroring.
      return { rooms: [], nextOffset: null, fetchedAt: Date.now(), source: 'tiktok-live-search' };
    }
    const page = await fetchLiveDiscoveryPage(LIVE_RELAY_API_URL, keyword, cursor);
    let nextOffset: number | null = null;
    if (page.nextCursor !== null) {
      const serverOffset = Number(page.nextCursor.split(':')[0]);
      nextOffset = Number.isSafeInteger(serverOffset) && serverOffset > offset ? serverOffset : offset + Math.max(1, page.rooms.length);
      channelCursors.set(`${keyword}::${nextOffset}`, page.nextCursor);
      if (channelCursors.size > 100) channelCursors.clear();
    }
    return { rooms: page.rooms, nextOffset, fetchedAt: Date.now(), source: 'tiktok-live-search' };
  });
  const monitor = { enabled: false, phase: 'stopped', uniqueId: 'demo_creator', pollIntervalSeconds: 30, checks: 0, failures: 0, lastCheckedAt: null as number | null, nextCheckAt: null as number | null, lastError: null };
  add('live.monitor.status', () => monitor);
  add('live.monitor.start', (p) => { Object.assign(monitor, { enabled: true, phase: 'waiting', uniqueId: bounded(p.uniqueId, 'uniqueId', 64), checks: monitor.checks + 1, lastCheckedAt: DEMO_AT }); return monitor; });
  add('live.monitor.stop', () => { Object.assign(monitor, { enabled: false, phase: 'stopped' }); return monitor; });
  add('creators.get', () => ({ creator: state.recentCreators.length ? state.creator : null })); add('creators.recent', () => ({ creators: state.recentCreators })); add('gifts.list', () => ({ gifts: state.gifts }));
  add('points.config.get', () => state.pointsConfig); add('points.config.set', (p) => { for (const [key, value] of Object.entries(p)) if (Object.hasOwn(state.pointsConfig, key) && ['number', 'boolean', 'string'].includes(typeof value)) state.pointsConfig[key] = typeof value === 'number' ? safeNumber(value) : value; return state.pointsConfig; });
  add('points.leaderboard', () => ({ viewers: board() }));
  add('points.adjust', (p) => { const viewer = state.leaderboard.find((v) => v.uniqueId === p.uniqueId); if (!viewer) throw new DemoRpcError('not_found', 'Unknown demo viewer.'); viewer.points = Math.max(0, safeNumber(viewer.points) + safeNumber(p.delta)); viewer.level = Math.floor(Number(viewer.points) / Math.max(10, safeNumber(state.pointsConfig.pointsPerLevel, 100))) + 1; return { ok: true }; });
  add('points.reset', () => { for (const v of state.leaderboard) { v.points = 0; v.level = 1; } return { ok: true }; });
  add('analytics.summary', (p) => ({ summary: { creatorUniqueId: p.creatorUniqueId, startDay: p.startDay, endDay: p.endDay, totals, days: [{ day: p.startDay, ...totals }], hours: [], sessions: 1, sessionList: [{ startedAt: Number(p.startDay) * 86400 + 43200, endedAt: Number(p.startDay) * 86400 + 61200, ...totals }], audience: { activeViewers: state.leaderboard.length, newViewers: Math.max(1, Math.floor(state.leaderboard.length / 2)) }, topViewers: state.leaderboard.map((viewer) => ({ uniqueId: viewer.uniqueId, chats: viewer.totalChats, gifts: viewer.totalCoins, diamonds: viewer.totalCoins, likes: viewer.totalLikes, shares: viewer.totalShares, interactions: Number(viewer.totalChats) + Number(viewer.totalCoins) + Number(viewer.totalLikes) + Number(viewer.totalShares), lastSeen: viewer.lastSeen })) } }));
  add('globals.list', () => ({ globals: state.globals }));
  const variables = () => ({ revision: state.typedGlobalsRevision ?? 'a'.repeat(64), variables: state.typedGlobals });
  add('globals.typed.list', variables);
  add('globals.typed.replace', (p) => { if (p.expectedRevision !== variables().revision) throw new DemoRpcError('conflict', 'Variables changed.'); const next = objectParams(p.variables); if (Object.keys(next).length > 60 || !Object.values(next).every(isRuntimeVariable)) throw new DemoRpcError('invalid_params', 'Invalid demo variables.'); state.typedGlobals = clone(next as Record<string, RuntimeVariable>); state.globals = Object.fromEntries(Object.entries(state.typedGlobals).map(([key, value]) => [key, variableText(value)])); state.typedGlobalsRevision = (BigInt(`0x${variables().revision}`) + 1n).toString(16).padStart(64, '0'); return variables(); });
  add('processors.status', () => ({ processors: [] }));
  add('cloud.status', status); add('cloud.restore', status); add('cloud.logout', () => { signedIn = false; return status(); });
  const demoBackup = () => ({ schemaVersion: 1, createdAt: new Date().toISOString(), legacySync: { records: [] }, workspaceSync: { schemaVersion: 2, cursor: 0, records: [] }, library: { items: [] }, mediaLibrary: { documents: [] }, assets: { items: [] } });
  const count = (value: unknown): number => Array.isArray(value) ? value.length : 0;
  const demoBackupSummary = (p: Record<string, unknown>) => {
    const manifest = (p.manifest ?? {}) as Record<string, Record<string, unknown>>;
    return { mode: 'replace', dryRun: p.dryRun === true, applied: p.dryRun !== true,
      legacySync: count(manifest.legacySync?.records), workspaceSync: count(manifest.workspaceSync?.records),
      library: count(manifest.library?.items), mediaLibrary: count(manifest.mediaLibrary?.documents),
      assets: count(manifest.assets?.items) };
  };
  add('cloud.backup.create', demoBackup); add('cloud.backup.preview', demoBackupSummary); add('cloud.backup.restore', demoBackupSummary);
  const demoBackups: Array<Record<string, unknown>> = [];
  add('cloud.backup.list', () => ({ items: demoBackups }));
  add('cloud.backup.createNamed', (p) => {
    const item = { id: `demo-${demoBackups.length + 1}`, name: String(p.name ?? 'Backup'),
      createdAt: new Date().toISOString(), sizeBytes: 0, workspaceSync: 0, library: 0, mediaLibrary: 0, assets: 0 };
    demoBackups.unshift(item);
    return item;
  });
  add('cloud.plan.get', (): AccountPlan => ({
    plan: 'free',
    limits: { maxRecords: 1000, maxBytes: 8_388_608, maxAssets: 200, maxAssetsBytes: 33_554_432, maxBackups: 3, maxBackupBytes: 16_777_216 },
    usage: { records: 0, recordBytes: 0, assets: 0, assetBytes: 0, backups: demoBackups.length, backupBytes: 0 },
  }));
  add('cloud.backup.get', () => demoBackup());
  add('cloud.backup.delete', (p) => {
    const index = demoBackups.findIndex((backup) => backup.id === p.id);
    if (index >= 0) demoBackups.splice(index, 1);
    return { deleted: true };
  });
  add('cloud.backup.restoreStored', demoBackupSummary);
  add('cloud.login.reserve', () => ({ operationId: crypto.randomUUID().replaceAll('-', '') })); add('cloud.login.begin', () => ({ browserUrl: '#demo-account' })); add('cloud.login.open', () => null); add('cloud.login.complete', () => { signedIn = true; return status(); }); add('cloud.login.cancel', status);
  add('sync.status', syncStatus); add('sync.configure', (p) => { state.sync.enabled = p.enabled === true; return syncStatus(); });
  add('sync.v2.selected', () => true);
  add('sync.v2.section', (p) => { if (p.section !== 'plugins') fail('This Cloud section is unavailable in the demo.'); return { pushed: 0, pulled: 0, workspacePending: 0, availableRecords: 0, conflicts: [], moreQueued: false }; });
  add('sync.v2.changes.list', () => []); add('sync.v2.variables.review', () => ({ changes: state.variableComparisons })); add('sync.v2.variables.fetch', () => ({ conflicts: [] }));
  for (const operation of ['send', 'apply', 'withdraw']) add(`sync.v2.variables.${operation}`, (p) => {
    const row = state.variableComparisons.find((r) => r.review === p.review); if (!row) throw new DemoRpcError('conflict', 'The displayed comparison is no longer current.');
    if (operation === 'apply') { if (row.cloud) state.typedGlobals[row.name] = clone(row.cloud); else delete state.typedGlobals[row.name]; state.typedGlobalsRevision = (BigInt(`0x${variables().revision}`) + 1n).toString(16).padStart(64, '0'); }
    state.globals = Object.fromEntries(Object.entries(state.typedGlobals).map(([key, value]) => [key, variableText(value)])); state.variableComparisons = state.variableComparisons.filter((r) => r !== row); return operation === 'apply' ? null : { conflicts: [] };
  });
  // Simulated catalog and signed-review install lifecycle. Everything is local
  // presentation: no archive exists, no network is contacted and the job stages
  // advance on bounded wall-clock timers so the review stays interactive.
  const catalogEntry = (id: unknown) => demoCatalogPlugins.find((entry) => entry.id === id);
  add('catalog.items', (p) => {
    const text = typeof p.query === 'string' ? p.query : '';
    const kind = typeof p.kind === 'string' ? p.kind : null;
    const matches = demoCatalogPlugins
      .filter((entry) => (!kind || kind === 'plugin') && matchesCatalogQuery(entry, text))
      .slice(0, 25);
    return { items: matches.map(catalogWireItem), nextCursor: null, dataState: 'ready' };
  });
  add('catalog.item', (p) => {
    const entry = catalogEntry(p.id);
    if (!entry || (typeof p.kind === 'string' && p.kind !== 'plugin')) throw new DemoRpcError('not_found', 'Unknown catalog item.');
    return catalogWireItem(entry);
  });
  add('catalog.mine', () => ({ items: [], nextCursor: null, dataState: 'ready' }));
  add('cloudLibrary.list', (p) => {
    const { meta } = demoManagerProfile;
    const query = typeof p.query === 'string' ? p.query.trim().toLowerCase() : '';
    const matches = p.scope === 'public' && !p.after && (!p.kind || p.kind === meta.kind) &&
      [meta.title, meta.slug].some(value => value.toLowerCase().includes(query));
    return { items: matches ? [clone(meta)] : [], nextCursor: null };
  });
  add('cloudLibrary.read', (p) => {
    const { meta } = demoManagerProfile;
    if (p.scope !== 'public' || p.id !== meta.id || p.revision !== meta.revision) {
      throw new DemoRpcError('not_found', 'Unknown demo library revision.');
    }
    return clone(demoManagerProfile);
  });
  const demoRegistry = { name: 'official', url: 'https://registry.example.test', enabled: true, priority: 1, scopes: ['*'], builtin: true, verified: true, fingerprints: [], description: 'Fictional demo registry; nothing is downloaded from it.', refreshedAt: DEMO_AT };
  add('registry.list', () => ({ registries: [clone(demoRegistry)] }));
  add('registry.defaults.get', () => ({ channel: 'stable', autoUpdate: 'notify', checkIntervalHours: 12, allowSideload: false }));
  const registryEntry = (entry: (typeof demoCatalogPlugins)[number]) => ({
    id: entry.id, name: entry.title, publisher: entry.publisher, description: entry.description,
    categories: [...entry.categories], latest: entry.version, runtime: 'js', channel: 'stable', updatedAt: DEMO_AT, registry: 'official',
  });
  add('registry.search', (p) => {
    const text = typeof p.query === 'string' ? p.query : '';
    const entries = demoCatalogPlugins
      .filter((entry) => matchesCatalogQuery(entry, text))
      .map(registryEntry);
    return { entries, total: entries.length, page: 1, pages: 1 };
  });
  add('registry.package', (p) => {
    const entry = catalogEntry(p.id);
    if (!entry) throw new DemoRpcError('not_found', 'Unknown registry package.');
    return {
      registry: 'official',
      document: {
        id: entry.id, name: entry.title, publisher: entry.publisher, description: entry.description,
        categories: [...entry.categories], 'dist-tags': { stable: entry.version },
        releases: [{
          version: entry.version, channel: 'stable', publishedAt: DEMO_AT, yanked: false, runtime: 'js',
          permissions: [...entry.permissions], capabilities: [...entry.capabilities],
        }],
      },
      liveStatuses: { [entry.version]: 'approved' },
    };
  });
  const installJobs = new Map<string, Record<string, unknown>>();
  const installReceipts: Array<Record<string, unknown>> = [];
  const jobTimers: Array<ReturnType<typeof setTimeout>> = [];
  const publishJob = (job: Record<string, unknown>) => wire.emitTopic('plugin.job', { job: clone(job) });
  const catalogPreview = (entry: (typeof demoCatalogPlugins)[number]) => ({
    id: entry.id,
    name: entry.title,
    version: entry.version,
    description: entry.description,
    runtime: 'js',
    securityModel: 'sandboxed',
    permissions: [...entry.permissions],
    capabilities: [...entry.capabilities],
    size: entry.size,
    digest: archiveDigest(entry),
    origin: { kind: 'registry', registry: 'demo', url: entry.id === overlayPreviewId ? stageAsset : 'https://registry.example.test' },
    signature: entry.id === overlayPreviewId ? { status: 'unsigned' } : { status: 'verified', publisher: entry.publisher, keyId: 'demo-key', source: 'demo' },
    change: 'install',
    permissionDiff: { addedPermissions: [...entry.permissions], removedPermissions: [], addedCapabilities: [...entry.capabilities], removedCapabilities: [] },
    requiresSideloadConsent: false,
    metadata: { publisher: entry.publisher, categories: [...entry.categories] },
    consentToken: `demo-consent-${entry.id}-${entry.version}`,
  });
  add('plugins.packages.inspect', (p) => {
    const spec = objectParams(p.spec);
    const entry = spec.kind === 'registry' ? catalogEntry(spec.id) : undefined;
    if (!entry) throw new DemoRpcError('not_found', 'The demo catalog only publishes its fixture plugins.');
    return catalogPreview(entry);
  });
  const baseTranslations = snapshot.translations;
  function contributes(pluginId: string) {
    if (pluginId === overlayPreviewId) return overlayInstalled();
    return snapshot.plugins.some(plugin => plugin.descriptor.id === pluginId
      && plugin.installed && plugin.enabled && plugin.available);
  }
  function syncContributions(pluginId: string) {
    const entry = catalogEntry(pluginId);
    if (entry?.contributions) {
      const idOf = (value: unknown): unknown =>
        typeof value === 'object' && value !== null && 'id' in value ? value.id : undefined;
      const active = contributes(pluginId);
      // Rebuild from the host catalog so disabled owners leave no messages
      // behind and a second demo never inherits this one's translations.
      snapshot.translations = clone(baseTranslations);
      for (const owner of demoCatalogPlugins) {
        if (!owner.contributions || !contributes(owner.id)) continue;
        for (const [locale, keys] of Object.entries(owner.contributions.translations)) {
          const target = (snapshot.translations[locale] ??= {});
          for (const [key, value] of Object.entries(keys)) {
            if (key.startsWith(owner.id + '.')) target[key] ??= value;
          }
        }
      }
      snapshot.eventTypes = snapshot.eventTypes?.filter(event =>
        event.source.kind !== 'plugin' || event.source.pluginId !== pluginId) ?? [];
      if (pluginId === overlayPreviewId) {
        const ui = normalizeUiDescriptor({ ...stageManifest.ui, pluginId });
        snapshot.pluginUis = (snapshot.pluginUis ?? []).filter(item => item.pluginId !== pluginId);
        if (active && ui) snapshot.pluginUis.push(ui);
      }
      if (!active) {
        const templateIds = new Set(entry.contributions.templates.map(idOf));
        snapshot.pluginTemplates = snapshot.pluginTemplates?.filter(template => !templateIds.has(idOf(template)));
        snapshot.actionTypes = snapshot.actionTypes.filter(action => action.source.kind !== 'plugin' || action.source.pluginId !== pluginId);
        return;
      }
      if (entry.capabilities.includes('events.publish')) {
        for (const event of entry.contributions.eventTypes) {
          if (!isBuiltinEventInput(event.type) && !snapshot.eventTypes.some(existing => existing.type === event.type)) {
            snapshot.eventTypes.push(clone(event));
          }
        }
      }
      for (const actionType of entry.contributions.actionTypes) {
        if (!snapshot.actionTypes.some((existing) => existing.id === actionType.id)) snapshot.actionTypes.push(clone(actionType));
      }
      const pluginTemplates = (snapshot.pluginTemplates ??= []);
      for (const template of entry.contributions.templates) {
        if (!pluginTemplates.some((existing) => idOf(existing) === idOf(template))) pluginTemplates.push(clone(template));
      }
    }
  }
  const loadStage = options.loadStage ?? (async () => (await import('../alerts/install.ts')).installStage());
  const finishInstall = (job: Record<string, unknown>, entry: (typeof demoCatalogPlugins)[number]) => {
    Object.assign(job, { stage: 'done', status: 'succeeded', updatedAt: Date.now() / 1000 });
    const existingPlugin = snapshot.plugins.find(plugin => plugin.descriptor.id === entry.id);
    if (existingPlugin && !existingPlugin.installed) {
      Object.assign(existingPlugin, { installed: true, enabled: true, available: true, running: true });
    } else if (!existingPlugin) {
      snapshot.plugins.push({ descriptor: clone(entry.descriptor), installed: true, enabled: true, available: true, running: true });
    }
    syncContributions(entry.id);
    const preview = catalogPreview(entry);
    const previous = installReceipts.findIndex(receipt => receipt.id === entry.id);
    if (previous >= 0) installReceipts.splice(previous, 1);
    installReceipts.push({
      id: entry.id, version: entry.version, origin: preview.origin,
      archiveDigest: preview.digest, signature: preview.signature,
      runtime: 'js', grantedPermissions: [...entry.permissions], grantedCapabilities: [...entry.capabilities],
      installedAt: Date.now(), updatedAt: Date.now(), policy: { channel: 'stable', autoUpdate: 'notify', pinned: false }, retained: [],
    });
    if (entry.id === overlayPreviewId) syncOverlay();
    publishJob(job);
    wire.emitTopic('plugin.updated', { pluginId: entry.id });
  };
  add('plugins.packages.install', (p) => {
    const spec = objectParams(p.spec);
    const entry = spec.kind === 'registry' ? catalogEntry(spec.id) : undefined;
    if (!entry) throw new DemoRpcError('not_found', 'The demo catalog only publishes its fixture plugins.');
    if (p.consentToken !== `demo-consent-${entry.id}-${entry.version}`) throw new DemoRpcError('consent_required', 'The review consent is stale; inspect the package again.');
    const job: Record<string, unknown> = {
      id: `demo-job-${entry.id}-${installJobs.size + 1}`, kind: 'install', pluginId: entry.id, toVersion: entry.version,
      stage: 'queued', status: 'queued', createdAt: Date.now() / 1000, updatedAt: Date.now() / 1000,
    };
    installJobs.set(String(job.id), job);
    if (entry.id === overlayPreviewId) {
      job.stage = 'verify';
      job.status = 'running';
      const active = () => !disposed && job.status === 'running';
      void loadStage().then(path => {
        if (!active()) return;
        stageEntry = path;
        finishInstall(job, entry);
      }, () => {
        if (!active()) return;
        job.stage = 'done';
        job.status = 'failed';
        job.error = { code: 'invalid-archive', message: 'Unable to load the verified Stage Alerts package.' };
        publishJob(job);
      });
      return { job: clone(job) };
    }
    const stages: Array<[string, number]> = [['resolve', 350], ['download', 700], ['verify', 350], ['extract', 350], ['activate', 350]];
    let elapsed = 250;
    for (const [stage, delay] of stages) {
      jobTimers.push(setTimeout(() => {
        if (disposed || job.status !== 'queued' && job.status !== 'running') return;
        job.stage = stage; job.status = 'running'; job.updatedAt = Date.now() / 1000;
        if (stage === 'download') job.progress = { done: entry.size, total: entry.size };
        publishJob(job);
      }, elapsed));
      elapsed += delay;
    }
    jobTimers.push(setTimeout(() => { if (!disposed && (job.status === 'queued' || job.status === 'running')) finishInstall(job, entry); }, elapsed));
    return { job: clone(job) };
  });
  add('plugins.jobs.cancel', (p) => {
    const job = installJobs.get(String(p.jobId));
    if (!job) throw new DemoRpcError('not_found', 'Unknown job.');
    if (job.status === 'queued' || job.status === 'running') { job.status = 'cancelled'; job.updatedAt = Date.now() / 1000; publishJob(job); }
    return { job: clone(job) };
  });
  add('plugins.packages.receipts', () => ({ receipts: clone(installReceipts) }));
  add('plugins.jobs.list', () => ({ jobs: [...installJobs.values()].map((job) => clone(job)) }));
  add('plugins.updates.list', () => ({ updates: [], checkedAt: DEMO_AT, errors: [] }));
  let stageEntry = '';
  const initialAlerts = defaultAlerts(locale);
  let savedAlerts: AlertSettings | undefined;
  function overlayInstalled() {
    return !!stageEntry && !options.liveRelay && snapshot.plugins.some(plugin =>
      plugin.descriptor.id === overlayPreviewId && plugin.installed && plugin.enabled && plugin.available);
  }
  // Use the SDK's WebView contract on a private target. Only scripted events
  // from this instance can reach the renderer, never the global window or relay.
  const overlayTarget = new EventTarget();
  let stopOverlay: (() => void) | undefined;
  function syncOverlay() {
    if (!overlayInstalled()) {
      stopOverlay?.();
      stopOverlay = undefined;
      return;
    }
    stopOverlay ??= connectOverlay(webViewSource(overlayTarget), signal => {
      options.onSignal?.(signal);
      const alert = alertFromSignal(savedAlerts ?? initialAlerts, signal);
      if (alert) options.onPlaybackAlert?.(alert);
    });
  }
  function pluginSettings(pluginId: string) {
    if (pluginId === overlayPreviewId && overlayInstalled()) {
      return { values: savedAlerts ?? initialAlerts, schema: { type: 'object', properties: {} } };
    }
    const settings = Object.hasOwn(state.pluginSettings, pluginId) ? state.pluginSettings[pluginId] : undefined;
    if (!settings) throw new DemoRpcError('not_found', 'Unknown plugin.');
    return settings;
  }
  add('plugins.settings.get', (p) => {
    const pluginId = bounded(p.pluginId, 'pluginId');
    return { pluginId, ...pluginSettings(pluginId) };
  });
  add('plugins.settings.set', (p) => {
    const pluginId = bounded(p.pluginId, 'pluginId');
    const settings = pluginSettings(pluginId);
    const values = objectParams(p.values);
    if (pluginId === overlayPreviewId) {
      const parsed = parseSettings(values);
      if (!parsed) throw new DemoRpcError('invalid_params', 'Invalid alert settings.');
      savedAlerts = parsed;
      return { pluginId, ...settings, values: parsed };
    }
    settings.values = { enabled: values.enabled === true, volume: Math.max(0, Math.min(100, safeNumber(values.volume, 50))) };
    return { pluginId, ...settings };
  });
  add('plugins.health', (p) => ({ pluginId: p.pluginId, ...(state.pluginHealth[String(p.pluginId)] ?? { ok: false, error: 'No simulated service.', latencyMs: 0 }) }));
  add('plugins.action.execute', () => fail('Plugin effects require the real host. Demo log actions remain available.'));
  add('plugins.toggle', (p) => {
    const plugin = snapshot.plugins.find(v => v.descriptor.id === p.pluginId);
    if (!plugin) throw new DemoRpcError('not_found', 'Unknown plugin.');
    plugin.enabled = p.enabled === true;
    syncContributions(plugin.descriptor.id);
    if (plugin.descriptor.id === overlayPreviewId) syncOverlay();
    return { ok: true };
  });
  for (const operation of ['enable', 'disable', 'install.set', 'uninstall']) {
    add(`plugins.${operation}`, (p) => {
      const plugin = snapshot.plugins.find(v => v.descriptor.id === p.pluginId);
      if (!plugin) throw new DemoRpcError('not_found', 'Unknown plugin.');
      if (operation === 'enable' || operation === 'disable') plugin.enabled = operation === 'enable';
      else plugin.installed = operation === 'install.set' && p.installed === true;
      syncContributions(plugin.descriptor.id);
      if (!plugin.installed) {
        const index = installReceipts.findIndex(receipt => receipt.id === plugin.descriptor.id);
        if (index >= 0) installReceipts.splice(index, 1);
      }
      if (plugin.descriptor.id === overlayPreviewId) {
        if (!plugin.installed) { savedAlerts = undefined; stageEntry = ''; }
        syncOverlay();
      }
      return { ok: true };
    });
  }
  add('sync.v2.stagePluginSettings', () => null);
  add('automation.set_enablement', (p) => {
    if (!Array.isArray(p.updates) || p.updates.length > 200) throw new DemoRpcError('invalid_params', 'Invalid enablement batch.');
    // A retired trigger must reject the batch before any earlier update is applied.
    const changes: Array<{ row: LiveAction | LiveEvent; enabled: boolean }> = [];
    const missing: Array<{ kind: string; id: string }> = [];
    for (const value of p.updates) {
      const update = objectParams(value);
      const kind = bounded(update.kind, 'kind');
      const id = bounded(update.id, 'id');
      const row = rows(kind).find(r => r.id === id);
      if (!row) {
        missing.push({ kind, id });
        continue;
      }
      const enabled = update.enabled === true;
      checkEnablement(kind, row, enabled);
      changes.push({ row, enabled });
    }
    for (const { row, enabled } of changes) row.enabled = enabled;
    if (changes.some(({ row }) => 'trigger' in row)) ruleIndex = undefined;
    return { updated: changes.length, missing };
  });
  add('bundles.assets.list', () => ({ items: [], nextCursor: null }));
  add('teams.accessible.list', () => ({ items: [] })); add('teams.hosts.list', () => ({ items: [] })); add('teams.devices.list', () => ({ items: [] }));
  add('teams.host.status', () => ({ state: 'stopped', hostId: null, lastError: null }));
  for (const method of ['teams.hosts.create', 'teams.invitations.redeem']) add(method, () => fail('Cloud teams and cross-device joins require a matching native host and backend.'));
  // Feed internally provisions definitions; the hidden Rankings product remains gated.
  const rankings = new Map<string, Record<string, unknown>>();
  add('rankings.list', () => ({ rankings: [...rankings.values()] })); add('rankings.create', (p) => { if (rankings.size >= 16) fail('Demo ranking limit reached.'); rankings.set(bounded(p.id, 'id'), p); return { ranking: p }; }); add('rankings.update', (p) => { const definition = objectParams(p.definition); const id = bounded(definition.id, 'id'); if (!rankings.has(id)) throw new DemoRpcError('not_found', 'Unknown ranking.'); rankings.set(id, definition); return { ranking: definition }; }); add('rankings.snapshot', (p) => ({ id: p.id, entries: [], total: 0, revision: 0 }));
  add('ui.feed.backfill', (p) => { const events = (state.feedJournal ?? []).filter((row) => row.cursor > safeNumber(p.after)).slice(0, 60); return { oldestCursor: state.feedJournal?.[0]?.cursor ?? 0, latestCursor: ticks, depth: state.feedJournal?.length ?? 0, gap: false, truncated: false, events }; });
  const wire = createDemoTransport(methods);
  function step(): boolean {
    if (disposed || !syntheticConnection || !state.liveStatus.connected || ticks >= demoLimits.maxTicks || wire.diagnostics().queuedResponses > 20) return false;
    if (ticks === 0) wire.emitTopic('live.connected', state.liveStatus);
    ticks += 1;
    const { event, data, type } = demoActivity(ticks, locale);
    event.creatorId = syntheticCreator;
    event.roomId = syntheticRoom;
    const viewer = state.leaderboard.find((user) => user.uniqueId === event.author);
    if (!viewer) return false;
    const config = state.pointsConfig;
    const rate = type === 'live.chat' ? 'pointsPerChat' : type === 'live.gift' ? 'pointsPerCoin' : type === 'live.like' ? 'pointsPerLike' : type === 'live.follow' ? 'pointsPerFollow' : type === 'live.share' ? 'pointsPerShare' : 'pointsPerJoin';
    const units = event.giftDetails?.diamonds ?? event.likeCount ?? 1;
    const base = config[`${rate}Enabled`] === true ? Math.max(0, safeNumber(config[rate])) * units : 0;
    const bonus = viewer.isSubscriber ? Math.max(0, safeNumber(config.subBonusMultiplier)) / 100 : 0;
    const delta = Number((base * (1 + bonus)).toFixed(2));
    viewer.points = Number((Number(viewer.points) + delta).toFixed(2));
    viewer.level = Math.floor(Number(viewer.points) / Math.max(10, safeNumber(config.pointsPerLevel, 100))) + 1;
    viewer.lastSeen = DEMO_AT + ticks * demoTiming.tickMs;
    event.points = Number(viewer.points); event.pointsDelta = delta; event.level = Number(viewer.level);
    if (event.kind === 'chat') { totals.chats += 1; viewer.totalChats = Number(viewer.totalChats) + 1; }
    if (event.kind === 'gift') { totals.giftEvents += 1; totals.gifts += event.giftDetails?.count ?? 0; totals.diamonds += units; viewer.totalCoins = Number(viewer.totalCoins) + units; }
    if (event.kind === 'like') {
      totals.likeEvents += 1; totals.likes += units; viewer.totalLikes = Number(viewer.totalLikes) + units;
      const previous = sessionLikes.get(event.author) ?? 0;
      event.likeUserTotal = previous + units; event.likeViewerKey = String(viewer.userId); sessionLikes.set(event.author, event.likeUserTotal);
      data.total = totals.likes; data.aggregation = { user: { previous, total: event.likeUserTotal } };
    }
    if (type === 'live.join') totals.joins += 1;
    if (type === 'live.follow') totals.follows += 1;
    if (type === 'live.share') { totals.shares += 1; viewer.totalShares = Number(viewer.totalShares) + 1; }
    (state.feedJournal ??= []).push({ cursor: ticks, event: { ...event } }); if (state.feedJournal.length > 60) state.feedJournal.shift();
    wire.emitTopic('live.ui-event', { event, cursor: ticks, sequence: ticks });
    wire.emitTopic('points.changed', { uniqueId: event.author, delta, totalPoints: event.points, level: event.level });
    wire.emitTopic('ui.points.snapshot', { viewers: board() });
    const topViewers = [...state.leaderboard].sort((left, right) => Number(right.totalCoins) - Number(left.totalCoins))
      .map((user, index) => ({ rank: index + 1, score: user.totalCoins, delta: 0, uniqueId: user.uniqueId, nickname: user.nickname, userId: user.userId }));
    wire.emitTopic('room.stats', { creatorId: syntheticCreator, roomId: syntheticRoom, viewers: state.leaderboard.length, totalUsers: state.leaderboard.length, topViewers });
    wire.emitTopic('live.likes-ranking', { creatorId: syntheticCreator, roomId: syntheticRoom, leaders: [...sessionLikes].sort((left, right) => right[1] - left[1]).flatMap(([uniqueId, score], index) => {
      const user = state.leaderboard.find((user) => user.uniqueId === uniqueId);
      return user ? [{ rank: index + 1, score, uniqueId, nickname: user.nickname, userId: user.userId }] : [];
    }) });
    const envelope: AutomationEvent = { id: event.msgId ?? '', type, platform: TIKTOK_PROVIDER_ID, timestamp: Number(viewer.lastSeen), data, user: { uniqueId: event.author, nickname: event.nickname ?? '', secUid: `demo-${event.author}`, userId: String(viewer.userId), avatarUrl: null, isSubscriber: event.isSubscriber ?? null, isModerator: event.isModerator ?? null }, points: { delta, total: event.points, level: event.level }, creator: creatorIdentity(), connectionId: state.liveStatus.connectionId };
    if (stopOverlay) {
      const detail = { topic: 'live.event', data: { event: envelope } };
      overlayTarget.dispatchEvent(new CustomEvent(overlayEvent, { detail }));
    }
    runRules(envelope);
    // Award the current room leader once per fictional activity cycle.
    const leader = topViewers[0];
    if (leader && ticks % DEMO_ACTIVITY_LENGTH === 0) {
      const winner = winnerEvent(String(leader.nickname || leader.uniqueId), Number(leader.score));
      if (stopOverlay) {
        const alert = styledAlert(savedAlerts ?? initialAlerts, winner);
        if (alert) {
          options.onSignal?.({ name: 'winner', id: alert.eventId, data: { name: String(leader.nickname || leader.uniqueId), count: Number(leader.score), message: alert.text, gift: '' } });
          options.onPlaybackAlert?.(alert);
        }
      }
      runRules(winner);
    }
    return true;
  }
  function runRules(envelope: AutomationEvent) {
    if (isLegacyLiveTrigger(envelope.type)) return;
    applyChatCommandFields(envelope);
    lastActivity.set(envelope.type, envelope);
    for (const rule of activeRules(envelope.type)) {
      const match = matchDemoRule(rule, envelope);
      if (!match) continue;
      const viewer = rule.cooldownScope === 'user' ? envelope.user?.uniqueId : undefined;
      const key = JSON.stringify([rule.id, viewer]);
      if (envelope.timestamp - (cooldowns.get(key) ?? 0) < rule.cooldownMs) continue;
      cooldowns.set(key, envelope.timestamp);
      runRule(rule, match, 'live', false);
    }
  }
  return { ...wire, state, step, scriptedPlaybackAllowed: !options.liveRelay, get paused() { return paused; }, setPaused(value: boolean) { paused = value; }, tick() { return !paused && step(); }, simulateError(value: boolean) { logError = value; },
    setConnectionExample(kind: ConnectionCase, message = '') { connectionExample = { kind, message }; },
    diagnostics: () => ({ ...wire.diagnostics(), ticks, paused, disposed, calls: state.calls.length, events: state.feedJournal?.length ?? 0, runs: state.automationRuns.length, relay: relaySession?.stats() ?? null }),
    wasSuccessful(method: string) { return committed.has(method); },
    pluginInstalled() { return snapshot.plugins.some((plugin) => plugin.installed); },
    overlayInstalled,
    stageSettings: () => savedAlerts ?? initialAlerts,
    stagePresent: () => Boolean(stageEntry),
    dispose() { disposed = true; stopOverlay?.(); closeRelaySession(); paused = true; wire.transport.detach(); committed.clear(); versions.clear(); cooldowns.clear(); lastActivity.clear(); sessionLikes.clear(); state.calls = []; state.feedJournal = []; state.automationRuns = []; },
  };
}
