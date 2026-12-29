import { describe, expect, it, vi } from 'vitest';
import { stageManifest } from '@tiktools/stage-alerts';
import { triggerOptions } from '@/entities/automation/lib/automation-records.ts';
import { createControlClient } from '@/shared/api/control-client.ts';
import { matchesStageManifest, unpackStage } from '@demo/alerts/install.ts';
import { stageDigest, stageSize, stageVersion } from '@demo/alerts/release.ts';
import { defaultAlerts } from '@demo/alerts/settings.ts';
import { overlayPreviewId } from '@demo/fixtures/catalog.ts';
import { createDemoHost } from '@demo/runtime/host.ts';
import * as liveRelay from '@demo/runtime/live-relay.ts';
import { createDemoFixture } from '../support/host.ts';
import { toUiEvent } from '../support/ui-event.ts';
import { isScenario, parseDemoOptions, scenarios } from '@demo/scenarios.ts';
import { useCreators } from '@/entities/connection/model/creators-state.ts';
import { createLiveFeedState } from '@/entities/live-event/model/live-feed-state.ts';
import { snapshotRuleTemplates } from '@/entities/rule-template/lib/rule-templates.ts';
import type { BehaviorSnapshot } from '@automation/behavior/types.ts';
import { flushPromises } from '@vue/test-utils';
import type { AnalyticsTotals, GiftCatalogEntry } from '@shared/messages.ts';
import { DEMO_ACTIVITY_LENGTH } from '@demo/fixtures/audience.ts';
import { ACTION_TYPE, ERROR_CODE, EVENT_KIND, RPC, TOPIC, defined } from '../../../shared/index.ts';

describe('public demo host', () => {
  it('exposes backup quotas without an overlay editor', async () => {
    const { client, dispose } = createDemoFixture('settings');
    try {
      await expect(client.call(RPC.cloudPlanGet, {})).resolves.toMatchObject({
        limits: { maxBackups: 3, maxBackupBytes: 16_777_216 },
        usage: { records: 0, assets: 0 },
      });
    } finally {
      dispose();
    }
  });

  it('populates the feed, profiles, gift catalog and analytics from the same six fictional viewers', async () => {
    // Arrange: the public demo host runs the Spanish feed scenario with its fictional viewers
    const host = createDemoHost('feed', 'es');
    const client = createControlClient({ transport: host.transport });
    client.attach();
    // Act: advance the scripted activity one step at a time, letting each step settle before the next
    for (let i = 0; i < DEMO_ACTIVITY_LENGTH; i++) {
      host.step();
      await Promise.resolve();
    }
    const events = defined(host.state.feedJournal).map((row) => toUiEvent(row.event));
    // Assert: the opening events come from six viewers, and the feed covers every kind of activity
    expect(new Set(events.slice(0, 9).map((event) => event.author)).size).toBe(6);
    expect(new Set(events.map((event) => event.kind))).toEqual(new Set(['chat', 'like', 'gift', 'member', 'social']));
    expect(events[6]).toMatchObject({ author: 'milo', text: 'Saludos desde Lima 👋', isModerator: true, isSubscriber: false });
    expect(events[0]).toMatchObject({ author: 'luna', isModerator: false, isSubscriber: true });
    expect(host.state.automationRuns).toEqual(expect.arrayContaining([expect.objectContaining({ summary: 'Hello Kai', test: false })]));
    const snapshot = await client.call<BehaviorSnapshot>(RPC.automationSnapshot, {});
    expect(snapshotRuleTemplates(snapshot)).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: 'demo.audio/speak-chat', event: expect.objectContaining({ enabled: false, trigger: EVENT_KIND.liveChat }) }),
    ]));
    const catalog =await client.call<{ gifts: GiftCatalogEntry[] }>('gifts.list', {});
    expect(catalog.gifts[0]).toMatchObject({ id: 'demo-rose', iconUrl: expect.any(String) });
    expect(events.filter((event) => event.kind === 'gift').map((event) => event.giftDetails?.count)).toEqual([1, 3, 2, 5, 1]);
    // Assert: every author is a leaderboard viewer, and points and level match each latest event
    for (const event of events) {
      expect(host.state.leaderboard.some((viewer) => viewer.uniqueId === event.author)).toBe(true);
      if (event.kind === 'gift') expect(event.giftDetails?.imageUrl).toBe(defined(catalog.gifts[0]).iconUrl);
    }
    for (const viewer of host.state.leaderboard) {
      const last = defined(events.findLast((event) => event.author === viewer.uniqueId));
      expect(viewer).toMatchObject({ points: last.points, level: last.level });
    }
    // Assert: analytics totals are exact sums of the six top viewers, so the dashboard matches the feed
    const { summary } = await client.call<{
      summary: {
        totals: AnalyticsTotals;
        topViewers: Array<{
          chats: number;
          likes: number;
          shares: number;
          diamonds: number;
        }>;
      };
    }>('analytics.summary', {});
    expect(summary.topViewers).toHaveLength(6);
    for (const [total, key] of [['chats', 'chats'], ['likes', 'likes'], ['shares', 'shares'], ['diamonds', 'diamonds']] as const)
      expect(summary.totals[total]).toBe(summary.topViewers.reduce((sum, viewer) => sum + viewer[key], 0));
    client.detach();
    host.dispose();
  });
  it('runs a generic live chat rule for a native TikTok chat event', async () => {
    const { host, client, dispose } = createDemoFixture('feed');
    await client.call(RPC.automationCreate, {
      kind: 'event',
      record: {
        schemaVersion: 1,
        id: 'generic-chat-rule',
        name: 'Generic chat rule',
        enabled: true,
        trigger: EVENT_KIND.liveChat,
        filters: [],
        cooldownMs: 0,
        cooldownScope: 'global',
        actionIds: ['speak-action'],
        runMode: 'all',
      },
    });
    host.step();
    await Promise.resolve();
    expect(host.state.automationRuns).toEqual(expect.arrayContaining([
      expect.objectContaining({ actionId: 'speak-action', eventId: 'generic-chat-rule', eventSource: 'live' }),
    ]));
    dispose();
  });
  it('awards the actual sender using the edited rates, toggles, subscriber bonus and gift quantity', async () => {
    const { host, client, dispose } = createDemoFixture('feed');
    const viewer = (id: string) => defined(host.state.leaderboard.find((user) => user.uniqueId === id));
    host.step();
    await Promise.resolve();
    expect(viewer('luna').points).toBe(121);
    await client.call(RPC.pointsConfigSet, { pointsPerLikeEnabled: false, pointsPerCoin: 2, pointsPerChat: 3, subBonusMultiplier: 100 });
    host.step();
    await Promise.resolve();
    expect(viewer('milo')).toMatchObject({ points: 85, totalLikes: 42 });
    expect(viewer('luna').points).toBe(121);
    host.step();
    await Promise.resolve();
    expect(viewer('sofia')).toMatchObject({ points: 66, totalCoins: 9 });
    host.step();
    await Promise.resolve();
    expect(viewer('kai')).toMatchObject({ points: 48, totalChats: 10 });
    for (let i = 0; i < 5; i++) {
      host.step();
      await Promise.resolve();
    }
    expect(viewer('nora')).toMatchObject({ points: 34, totalCoins: 5 });
    expect(viewer('leo').points).toBe(20);
    dispose();
  });
  it('keeps offline and session examples disconnected, then permits recovery without credentials', async () => {
    const { host, client, dispose } = createDemoFixture('connection');
    for (const [kind, code] of [['offline', 'creator_offline'], ['auth', 'authentication_required']] as const) {
      host.setConnectionExample(kind, `Example: ${kind}`);
      await expect(client.call(RPC.liveConnect, { uniqueId: 'demo_creator' })).rejects.toMatchObject({ code, message: `Example: ${kind}` });
      expect(host.state.liveStatus.connected).toBe(false);
      expect(host.step()).toBe(false);
    }
    host.setConnectionExample('normal');
    await client.call(RPC.liveConnect, { uniqueId: 'demo_creator' });
    expect(host.state.liveStatus.connected).toBe(true);
    expect(host.step()).toBe(true);
    dispose();
  });
  it('simulates reversible action errors without claiming that the LIVE connection failed', () => {
    const host = createDemoHost('feed');
    host.simulateError(true);
    host.step();
    expect(host.state.automationRuns.at(-1)).toMatchObject({ status: 'error', error: expect.stringContaining('simulated action failure') });
    expect(host.state.liveStatus.connected).toBe(true);
    host.simulateError(false);
    host.step();
    host.step();
    host.step();
    expect(host.state.automationRuns.at(-1)).toMatchObject({ status: 'ok' });
    host.dispose();
  });
  it('feeds the real application state through its current topic and journal contract', async () => {
    const { host, client, dispose } = createDemoFixture('feed');
    const feed = createLiveFeedState(client, { systemAuthor: () => 'Demo', discontinuityText: () => 'Resumed' });
    host.step();
    await flushPromises();
    await vi.waitFor(() => {
      expect(feed.events.value.some((event) => event.text === 'Hello RemakeLive Studio!')).toBe(true);
    });
    expect(feed.events.value.some((event) => event.text === 'Hello RemakeLive Studio!')).toBe(true);
    expect(feed.diagnostics()).toMatchObject({ received: 1, cursor: 1 });
    feed.dispose();
    dispose();
  });
  it('connects, delivers an event and records a simulated automation result', async () => {
    const { host, client, dispose } = createDemoFixture('connection');
    const feed: unknown[] = [];
    const runs: unknown[] = [];
    client.onTopic(TOPIC.liveUiEvent, (event) => feed.push(event));
    client.onTopic('automation.run.completed', (run) => runs.push(run));
    expect(host.step()).toBe(false);
    await client.call(RPC.liveConnect, { uniqueId: 'fictional_creator' });
    expect(host.step()).toBe(true);
    await Promise.resolve();
    expect(feed).toHaveLength(1);
    expect(runs).toHaveLength(1);
    expect(host.state.automationRuns[0]).toMatchObject({ summary: 'Hello Luna', test: false, status: 'ok' });
    for (let i = 0; i < 400; i++) {
      host.step();
      await Promise.resolve();
    }
    expect(host.diagnostics()).toMatchObject({ ticks: 300, events: 60, runs: 60 });
    dispose();
    expect(host.diagnostics()).toMatchObject({ callbacks: 0, queuedResponses: 0, disposed: true, events: 0, runs: 0 });
  });
  it('keeps feed, ranking, and automation identity coherent on reconnect and channel switch', async () => {
    const { host, client, dispose } = createDemoFixture('connection');
    const feeds: Array<{ event: { creatorId: string, roomId: string, msgId: string } }> = [];
    const stats: Array<{ creatorId: string, roomId: string }> = [];
    const rankings: Array<{ creatorId: string, roomId: string, leaders: unknown[] }> = [];
    client.onTopic<typeof feeds[number]>(TOPIC.liveUiEvent, value => feeds.push(value));
    client.onTopic<typeof stats[number]>(TOPIC.roomStats, value => stats.push(value));
    client.onTopic<typeof rankings[number]>(TOPIC.liveLikesRanking, value => rankings.push(value));
    try {
      const first = await client.call<{ roomId: string, connectionId: string }>(RPC.liveConnect, { uniqueId: 'channel_a' });
      await client.call(RPC.automationCreate, { kind: 'action', record: {
        schemaVersion: 1, id: 'identity-log', name: 'Identity log', typeId: ACTION_TYPE.coreLog, enabled: true,
        config: { message: '{{ event.creator.uniqueId }}:{{ event.creator.roomId }}:{{ event.connectionId }}' },
      } });
      await client.call(RPC.automationCreate, { kind: 'event', record: {
        schemaVersion: 1, id: 'identity-rule', name: 'Identity rule', enabled: true, trigger: EVENT_KIND.liveChat,
        filters: [], cooldownMs: 0, cooldownScope: 'global', actionIds: ['identity-log'], runMode: 'all',
      } });
      expect(host.step()).toBe(true);
      await flushPromises();
      expect(feeds.at(-1)?.event).toMatchObject({ creatorId: 'channel_a', roomId: first.roomId });
      expect(stats.at(-1)).toMatchObject({ creatorId: 'channel_a', roomId: first.roomId });
      expect(rankings.at(-1)).toMatchObject({ creatorId: 'channel_a', roomId: first.roomId });
      expect(host.state.automationRuns.at(-1)?.summary).toBe(`channel_a:${first.roomId}:${first.connectionId}`);
      expect(host.state.creator).toMatchObject({ uniqueId: 'channel_a', roomId: first.roomId });
      const firstId = feeds[0]?.event.msgId;
      await client.call(RPC.liveDisconnect, {});
      expect(host.step()).toBe(false);
      const again = await client.call<{ roomId: string, connectionId: string }>(RPC.liveConnect, { uniqueId: 'channel_a' });
      expect(again.roomId).toBe(first.roomId);
      expect(again.connectionId).not.toBe(first.connectionId);
      expect(host.step()).toBe(true);
      await flushPromises();
      expect(feeds.at(-1)?.event.msgId).not.toBe(firstId);
      expect(rankings.at(-1)?.leaders.length).toBeGreaterThan(0);
      const switched = await client.call<{ roomId: string, connectionId: string }>(RPC.liveConnect, { uniqueId: 'channel_b' });
      expect(switched.roomId).not.toBe(first.roomId);
      expect(host.state.feedJournal).toEqual([]);
      expect(host.step()).toBe(true);
      expect(host.step()).toBe(true);
      await flushPromises();
      expect(feeds.at(-1)?.event).toMatchObject({ creatorId: 'channel_b', roomId: switched.roomId });
      expect(rankings.at(-1)).toMatchObject({ creatorId: 'channel_b', roomId: switched.roomId, leaders: [] });
      expect(host.state.automationRuns.at(-1)?.summary).toBe(`channel_b:${switched.roomId}:${switched.connectionId}`);
      expect(host.state.feedJournal?.every(row => row.event.creatorId === 'channel_b')).toBe(true);
      expect(new Set(feeds.map(row => row.event.msgId)).size).toBe(feeds.length);
    } finally {
      dispose();
    }
  });
  it('keeps fictional journal entries out of the real relay session', async () => {
    const relay = vi.spyOn(liveRelay, 'openLiveRelay').mockResolvedValue({
      roomId: 'real-room', snapshot: null,
      stats: () => ({ messages: 0, bytes: 0, acks: 0, decodeErrors: 0 }),
      close: vi.fn(), setCloseHandler: vi.fn(),
    });
    const host = createDemoHost('feed', 'en', { liveRelay: true });
    const client = createControlClient({ transport: host.transport });
    client.attach();
    try {
      expect(host.step()).toBe(true);
      expect(host.state.feedJournal).toHaveLength(1);
      await client.call(RPC.liveConnect, { uniqueId: 'relay_creator' });
      expect(relay).toHaveBeenCalledTimes(1);
      expect(host.state.feedJournal).toEqual([]);
      expect(host.step()).toBe(false);
    } finally {
      client.detach();
      host.dispose();
    }
  });
  it('updates creator subscribers on both connection and reconnect', async () => {
    const { client, dispose } = createDemoFixture('connection');
    const creators = useCreators(client, { noteCreatorSeen: vi.fn(), mergeRecentNames: vi.fn() });
    try {
      await creators.refresh();
      expect(creators.activeCreatorRecord.value?.uniqueId).toBe('demo_creator');
      await client.call(RPC.liveConnect, { uniqueId: 'channel_a' });
      await vi.waitFor(() => expect(creators.activeCreatorRecord.value).toMatchObject({ uniqueId: 'channel_a', connectCount: 1 }));
      await client.call(RPC.liveDisconnect, {});
      await client.call(RPC.liveConnect, { uniqueId: 'channel_a' });
      await vi.waitFor(() => expect(creators.activeCreatorRecord.value?.connectCount).toBe(2));
      expect(creators.recentCreators.value[0]?.uniqueId).toBe('channel_a');
    } finally {
      creators.dispose();
      dispose();
    }
  });
  it('keeps global automation cooldowns across simulated room changes', async () => {
    const { host, client, dispose } = createDemoFixture('connection');
    try {
      await client.call(RPC.automationCreate, { kind: 'event', record: {
        schemaVersion: 1, id: 'global-cooldown', name: 'Global cooldown', enabled: true, trigger: EVENT_KIND.liveChat,
        filters: [], cooldownMs: 60000, cooldownScope: 'global', actionIds: ['welcome-action'], runMode: 'all',
      } });
      await client.call(RPC.liveConnect, { uniqueId: 'channel_a' });
      expect(host.step()).toBe(true);
      await flushPromises();
      expect(host.state.automationRuns.filter(run => run.eventId === 'global-cooldown')).toHaveLength(1);
      await client.call(RPC.liveConnect, { uniqueId: 'channel_b' });
      expect(host.step()).toBe(true);
      expect(host.step()).toBe(true);
      expect(host.step()).toBe(true);
      await flushPromises();
      expect(host.state.automationRuns.filter(run => run.eventId === 'global-cooldown')).toHaveLength(1);
    } finally {
      dispose();
    }
  });
  it('finds the released overlay by desktop name, package ID and translated category', async () => {
    const { client, dispose } = createDemoFixture();
    try {
      for (const query of ['  Stage  ALERTS ', 'tiktools.stage-alerts', 'alertas overlay']) {
        const catalog = await client.call(RPC.catalogItems, { kind: 'plugin', query });
        expect(catalog).toMatchObject({ items: [{ identity: { id: overlayPreviewId } }] });
        const registry = await client.call(RPC.registrySearch, { query });
        expect(registry).toMatchObject({ entries: [{ id: overlayPreviewId }], total: 1 });
      }
    } finally {
      dispose();
    }
  });

  it('accepts the pinned Stage archive only when the browser plugin contract matches', () => {
    const archive = { ...stageManifest, version: stageVersion, repository: 'https://example.test/archive' };
    expect(matchesStageManifest(archive)).toBe(true);
    expect(matchesStageManifest({ ...archive, version: 'invalid' })).toBe(false);
    expect(matchesStageManifest({ ...archive, capabilities: [] })).toBe(false);
    expect(matchesStageManifest({ ...archive, ui: { ...archive.ui, entry: 'other.html' } })).toBe(false);
  });

  it('rejects a corrupt package before activating Stage or issuing an install receipt', async () => {
    const loadStage = () => unpackStage(new Uint8Array(stageSize));
    const host = createDemoHost('feed', 'en', { loadStage });
    const client = createControlClient({ transport: host.transport });
    client.attach();
    try {
      const spec = { kind: 'registry', id: overlayPreviewId };
      const review = await client.call<{ consentToken: string }>(RPC.pluginsPackagesInspect, { spec });
      expect(review).toMatchObject({ digest: stageDigest, signature: { status: 'unsigned' } });
      await client.call(RPC.pluginsPackagesInstall, { spec, consentToken: review.consentToken });
      await vi.waitFor(async () => {
        const result = await client.call('plugins.jobs.list', {});
        expect(result).toMatchObject({ jobs: [{ status: 'failed' }] });
      });
      expect(host.overlayInstalled()).toBe(false);
      expect(host.stagePresent()).toBe(false);
      await expect(client.call(RPC.automationSnapshot, {})).resolves.toMatchObject({ eventTypes: [] });
      await expect(client.call('plugins.packages.receipts', {})).resolves.toEqual({ receipts: [] });
    } finally {
      client.detach();
      host.dispose();
    }
  });

  it('registers the verified plugin event for its owner and withdraws it without removing saved rules', async () => {
    const host = createDemoHost('feed', 'es', { loadStage: async () => stageManifest.ui.entry });
    const client = createControlClient({ transport: host.transport });
    client.attach();
    const pluginId = stageManifest.id;
    const declared = defined(stageManifest.eventTypes[0], 'Stage event');
    const snapshot = () => client.call<BehaviorSnapshot>(RPC.automationSnapshot, {});
    const custom = { data: { ...declared.sample, text: 'Custom alert' } };
    const testEvent = (event?: typeof custom) => client.call(RPC.automationTest, {
      kind: 'action', trigger: declared.type,
      ...(event ? { event } : {}),
      record: {
        schemaVersion: 1, id: 'extension-test', name: 'Log alert', enabled: true,
        typeId: ACTION_TYPE.coreLog, config: { message: '{{ event.data.text }}' },
      },
    });
    try {
      const before = await snapshot();
      expect(before.eventTypes).toEqual([]);
      await expect(testEvent(custom)).rejects.toMatchObject({ code: 'demo_unsupported' });
      const spec = { kind: 'registry', id: pluginId };
      const review = await client.call<{ consentToken: string }>(RPC.pluginsPackagesInspect, { spec });
      expect(review).toMatchObject({ capabilities: stageManifest.capabilities });
      await client.call(RPC.pluginsPackagesInstall, { spec, consentToken: review.consentToken });
      await vi.waitFor(() => expect(host.overlayInstalled()).toBe(true));

      // The picker and manual tests receive the same descriptor, fields and sample as the package.
      const active = await snapshot();
      expect(active.eventTypes).toEqual([{ ...declared, source: { kind: 'plugin', pluginId } }]);
      expect(active.translations.es).toMatchObject(stageManifest.translations.es);
      const label = defined(active.translations.es?.[declared.title.i18key], 'translated event name');
      const choices = triggerOptions(active.eventTypes ?? [], String, () => label);
      expect(choices).toContainEqual({ value: declared.type, plugin: pluginId, label });
      await expect(testEvent(custom)).resolves.toMatchObject({
        status: 'ok', eventName: declared.type, eventData: custom.data, summary: custom.data.text,
      });
      await expect(testEvent()).resolves.toMatchObject({
        status: 'ok', eventName: declared.type, eventData: declared.sample, summary: declared.sample.text,
      });
      const rule = {
        schemaVersion: 1, id: 'extension-rule', name: 'Saved alert', enabled: true,
        trigger: declared.type, filters: [], actionIds: [], cooldownMs: 0, cooldownScope: 'global', runMode: 'all',
      };
      await client.call(RPC.automationCreate, { kind: 'event', record: rule });

      // Pinning a test value must not modify the installed package's sample.
      const filters = [{ path: 'event.data.text', operator: 'eq', value: 'Pinned text' }];
      await expect(client.call(RPC.automationTest, {
        kind: 'event', record: { ...rule, filters },
      })).resolves.toMatchObject({ eventData: { text: 'Pinned text' } });
      expect((await snapshot()).eventTypes).toEqual(active.eventTypes);
      await expect(testEvent()).resolves.toMatchObject({ eventData: declared.sample });

      // A fresh host cannot inherit the active owner's catalog.
      const other = createDemoFixture();
      try {
        const clean = await other.client.call<BehaviorSnapshot>(RPC.automationSnapshot, {});
        expect(clean.eventTypes).toEqual([]);
        expect(clean.translations).toEqual(before.translations);
      } finally {
        other.dispose();
      }

      await client.call(RPC.pluginsToggle, { pluginId, enabled: false });
      const withdrawn = await snapshot();
      expect(withdrawn.eventTypes).toEqual([]);
      expect(withdrawn.translations).toEqual(before.translations);
      expect(withdrawn.events).toContainEqual(rule);
      await expect(testEvent()).rejects.toMatchObject({ code: 'demo_unsupported' });
      await expect(testEvent(custom)).rejects.toMatchObject({ code: 'demo_unsupported' });
      await client.call(RPC.pluginsToggle, { pluginId, enabled: true });
      expect((await snapshot()).eventTypes).toEqual(active.eventTypes);
    } finally {
      client.detach();
      host.dispose();
    }
  });

  it('validates saved alerts and clears them on uninstall while leaving disabled rules silent', async () => {
    vi.useFakeTimers();
    const onPlaybackAlert = vi.fn();
    const host = createDemoHost('feed', 'es', { onPlaybackAlert, loadStage: async () => 'stage' });
    const client = createControlClient({ transport: host.transport });
    client.attach();
    const pluginId = overlayPreviewId;
    const read = () => client.call(RPC.pluginsSettingsGet, { pluginId });
    const write = (values: unknown) => client.call(RPC.pluginsSettingsSet, { pluginId, values });
    const install = async () => {
      const spec = { kind: 'registry', id: pluginId };
      const result = await client.call<{ consentToken: string }>(RPC.pluginsPackagesInspect, { spec });
      await client.call(RPC.pluginsPackagesInstall, { spec, consentToken: result.consentToken });
      await vi.runAllTimersAsync();
    };
    try {
      // Arrange a consented installation with only gift alerts enabled.
      const defaults = defaultAlerts('es');
      await expect(write(defaults)).rejects.toMatchObject({ code: ERROR_CODE.notFound });
      await install();
      await expect(read()).resolves.toMatchObject({ values: defaults });
      const values = {
        gift: { enabled: true, accent: 'mint', seconds: 2, message: 'Gracias {name} por {gift}' },
        follow: { ...defaults.follow, enabled: false },
      };
      await write(values);

      // Invalid replacement settings must leave both rules untouched.
      for (const invalid of [{ seconds: 0 }, { accent: 'url(x)' }, { message: ' ' }, { enabled: 1 }]) {
        const gift = { ...values.gift, ...invalid };
        await expect(write({ ...values, gift })).rejects.toMatchObject({ code: 'invalid_params' });
      }
      await expect(read()).resolves.toMatchObject({ values });
      const advance = async (steps: number) => {
        for (let tick = 0; tick < steps; tick++) {
          expect(host.step()).toBe(true);
          await Promise.resolve();
        }
      };
      const firstFollowTick = 6;
      await advance(firstFollowTick);
      expect(onPlaybackAlert).toHaveBeenCalledTimes(1);
      expect(onPlaybackAlert).toHaveBeenCalledWith(expect.objectContaining({
        text: 'Gracias Sofía por Rose', durationMs: 2000, accent: 'mint',
      }));

      // Disabled plugins cannot read, write or emit. Reinstall starts fresh.
      await client.call(RPC.pluginsToggle, { pluginId, enabled: false });
      await expect(read()).rejects.toMatchObject({ code: ERROR_CODE.notFound });
      await expect(write(defaults)).rejects.toMatchObject({ code: ERROR_CODE.notFound });
      await advance(DEMO_ACTIVITY_LENGTH);
      expect(onPlaybackAlert).toHaveBeenCalledTimes(1);
      await client.call('plugins.uninstall', { pluginId });
      await install();
      await expect(read()).resolves.toMatchObject({ values: defaults });
      const restored = await client.call<BehaviorSnapshot>(RPC.automationSnapshot, {});
      expect(restored.eventTypes).toMatchObject(stageManifest.eventTypes);

      // Installation activates the SDK rules even if the editor is closed without saving.
      onPlaybackAlert.mockClear();
      await advance(DEMO_ACTIVITY_LENGTH);
      expect(onPlaybackAlert).toHaveBeenCalledWith(expect.objectContaining({ kind: 'winner' }));
      expect(onPlaybackAlert).toHaveBeenCalledWith(expect.objectContaining({ kind: 'follow' }));
      expect(onPlaybackAlert).toHaveBeenCalledWith(expect.objectContaining({ kind: 'gift', accent: 'gold' }));
    } finally {
      client.detach();
      host.dispose();
      vi.useRealTimers();
    }
  });

  it('renders an overlay action only for an installed, enabled plugin', async () => {
    const onOverlayAlert = vi.fn();
    const host = createDemoHost('feed', 'en', { onOverlayAlert, loadStage: async () => 'stage' });
    const client = createControlClient({ transport: host.transport });
    client.attach();
    const record = { schemaVersion: 1, id: 'overlay-test', name: 'Show alert', enabled: true,
      typeId: ACTION_TYPE.overlayShowAlert, config: { text: '{{ event.user.uniqueId }} followed!',
        document: 'demo-overlay', durationMs: '5000' } };
    const testAction = () => client.call(RPC.automationTest, { kind: 'action', record });
    const templateIds = async () => {
      const snapshot = await client.call<BehaviorSnapshot>(RPC.automationSnapshot, {});
      return snapshotRuleTemplates(snapshot).map(template => template.id)
        .filter(id => id.startsWith(overlayPreviewId + '/'));
    };
    try {
      expect(host.overlayInstalled()).toBe(false);
      await expect(testAction()).resolves.toMatchObject({ status: 'error' });
      expect(onOverlayAlert).not.toHaveBeenCalled();
      const spec = { kind: 'registry', id: overlayPreviewId };
      const result = await client.call<{ consentToken: string }>(RPC.pluginsPackagesInspect, { spec });
      await client.call(RPC.pluginsPackagesInstall, { spec, consentToken: result.consentToken });
      await vi.waitFor(() => expect(host.overlayInstalled()).toBe(true), { timeout: 5000 });
      await expect(testAction()).resolves.toMatchObject({ status: 'ok', summary: 'luna followed!' });
      expect(await templateIds()).toEqual(['gift-alert', 'follow-alert', 'chat-alert', 'winner-alert']
        .map(id => overlayPreviewId + '/' + id));
      expect(onOverlayAlert).toHaveBeenCalledWith(expect.objectContaining({
        kind: 'chat', accent: 'pink', effect: 'rise', badge: true, sound: false,
        document: 'demo-overlay', text: 'luna followed!', durationMs: 5000, eventId: expect.any(String),
      }), true);
      const named = { ...record, config: { ...record.config, text: '{{ event.user.nickname }} followed!' } };
      await expect(client.call(RPC.automationTest, { kind: 'action', record: named })).resolves.toMatchObject({
        status: 'ok', summary: 'Luna followed!',
      });
      // Omit the target to use the same default as the desktop guest.
      const defaultTarget = { ...record, config: { text: 'Welcome {{event.user.nickname}}' } };
      await expect(client.call(RPC.automationTest, { kind: 'action', record: defaultTarget })).resolves.toMatchObject({
        status: 'ok', summary: 'Welcome Luna',
      });
      expect(onOverlayAlert).toHaveBeenLastCalledWith(expect.objectContaining({
        document: 'main', text: 'Welcome Luna', durationMs: 5000, eventId: expect.any(String),
      }), true);

      // The display adapter cannot look up arbitrary paths, even when core.log can.
      for (const invalid of [
        { text: '{{ globals.greeting }}' }, { text: '{{ event.data.giftName }}' }, { text: '{{match.other}}' },
        { text: '🎁'.repeat(129) }, { durationMs: 60001 }, { document: '*' }, { document: '' }, { document: ' main ' },
      ]) {
        const bad = { ...record, config: { ...record.config, ...invalid } };
        await expect(client.call(RPC.automationTest, { kind: 'action', record: bad })).resolves.toMatchObject({ status: 'error' });
      }
      expect(onOverlayAlert).toHaveBeenCalledTimes(3);
      const chat = { ...record, config: { text: '{{ event.data.comment }}' } };
      const literal = '{{ globals.greeting }}';
      await expect(client.call(RPC.automationTest, {
        kind: 'action', record: chat, trigger: EVENT_KIND.liveChat, event: { data: { comment: literal } },
      })).resolves.toMatchObject({ status: 'ok', summary: literal });
      expect(onOverlayAlert).toHaveBeenLastCalledWith(expect.objectContaining({ text: literal, document: 'main' }), true);
      await client.call(RPC.pluginsToggle, { pluginId: overlayPreviewId, enabled: false });
      expect(host.overlayInstalled()).toBe(false);
      await expect(testAction()).resolves.toMatchObject({ status: 'error' });
      expect(onOverlayAlert).toHaveBeenCalledTimes(4);
      expect(await templateIds()).toEqual([]);
      await client.call(RPC.pluginsToggle, { pluginId: overlayPreviewId, enabled: true });
      expect(await templateIds()).toHaveLength(4);

      // A ranking has its own score and identity without a LIVE user.
      const winner = { ...record, config: { ...record.config,
        text: '{{ event.data.winnerId }} · {{ event.data.winnerScore }}' } };
      const event = {
        schemaVersion: 1, id: 'demo-ranking', name: 'Ranking', enabled: true,
        trigger: 'competition.winner.selected', filters: [], actionIds: [winner.id],
        cooldownMs: 0, cooldownScope: 'global', runMode: 'all',
      };
      await client.call(RPC.automationCreate, { kind: 'action', record: winner });
      await client.call(RPC.automationCreate, { kind: 'event', record: event });
      await expect(client.call(RPC.automationFire, { record: event })).resolves.toMatchObject({
        status: 'ok', summary: 'Luna · 42',
      });
      onOverlayAlert.mockClear();
      for (let index = 0; index < DEMO_ACTIVITY_LENGTH; index++) {
        expect(host.step()).toBe(true);
        await Promise.resolve();
      }
      expect(onOverlayAlert).toHaveBeenCalledTimes(1);
      expect(onOverlayAlert).toHaveBeenCalledWith(expect.objectContaining({
        kind: 'winner', text: 'Luna · 10', document: 'demo-overlay',
      }), false);
      await client.call('plugins.uninstall', { pluginId: overlayPreviewId });
      await expect(client.call(RPC.automationSnapshot, {})).resolves.toMatchObject({ eventTypes: [] });
      expect(await templateIds()).toEqual([]);
    } finally {
      client.detach();
      host.dispose();
    }
  });
  it('rejects stale changes and never executes supplied code or network effects', async () => {
    const { client, dispose } = createDemoFixture('cloud');
    const call = () => client.call(RPC.syncV2VariablesApply, { review: 'demo-review-1' });
    await call();
    await expect(call()).rejects.toMatchObject({ code: 'conflict' });
    await expect(client.call('automation.script.analyze', { source: 'throw new Error()' })).rejects.toMatchObject({ code: 'demo_unsupported' });
    await expect(
      client.call('plugins.action.execute', { actionType: 'http', config: { url: 'https://example.com' } }),
    ).rejects.toMatchObject({ code: 'demo_unsupported' });
    for (const method of ['widgets.status', 'widgets.documentsList', 'bundles.overlays.list']) {
      await expect(client.call(method, {})).rejects.toMatchObject({ code: ERROR_CODE.methodNotFound });
    }
    await expect(client.call('shell.execute', {})).rejects.toMatchObject({ code: ERROR_CODE.methodNotFound });
    dispose();
  });
  it('has deterministic initial state and bounded explicit startup replies for every scenario', async () => {
    for (const id of Object.keys(scenarios).filter(isScenario)) {
      const a = createDemoHost(id);
      const b = createDemoHost(id);
      expect(a.state).toEqual(b.state);
      const client = createControlClient({ transport: a.transport });
      client.attach();
      const status = await client.call<{ connected: boolean }>('live.status', {});
      expect(status.connected, `${id} should only be seeded live when it reads live events`).toBe(id === 'feed');
      for (const method of [
        RPC.systemInfo,
        RPC.appStateGet,
        RPC.automationSnapshot,
        RPC.automationRuns,
        RPC.pointsConfigGet,
        RPC.pointsLeaderboard,
        'live.status',
        'live.monitor.status',
        'creators.recent',
        RPC.globalsList,
        'processors.status',
      ])
        expect(await client.call(method, {})).toBeDefined();
      expect(client.diagnostics?.().pending).toBe(0);
      client.detach();
      a.dispose();
      b.dispose();
    }
  });
  it('validates public parameters without promoting hidden screens', () => {
    expect(parseDemoOptions('?embed=feed').route).toBe('/feed');
    expect(parseDemoOptions('?framed=1').framed).toBe(true);
    expect(parseDemoOptions('').framed).toBe(false);
    expect(parseDemoOptions('?preview=1').preview).toBe(true);
    expect(parseDemoOptions('').preview).toBe(false);
    expect(parseDemoOptions('?live=1').live).toBe(true);
    for (const params of [
      '?live=1&framed=1', '?live=1&embed=feed', '?live=1&showcase=1',
      '?live=1&preview=1', '?live=1&tour=connection',
    ]) expect(() => parseDemoOptions(params)).toThrow('Real LIVE requires the standalone demo.');
    expect(parseDemoOptions('').live).toBe(false);
    for (const params of ['?framed=0', '?framed=true', '?framed=other', '?preview=0', '?preview=true']) {
      expect(() => parseDemoOptions(params)).toThrow();
    }
    for (const params of ['?live=0', '?live=true']) expect(() => parseDemoOptions(params)).toThrow();
    expect(parseDemoOptions('?embed=feed').initialEvents).toBe(1);
    expect(parseDemoOptions('?embed=feed&events=9').initialEvents).toBe(9);
    for (const params of [
      '?scenario=overlays',
      '?embed=overlays',
      '?route=/overlays',
      '?embed=feed&events=13',
      '?embed=feed&events=-1',
      '?embed=feed&events=1.5',
      '?events=9',
      '?embed=connection&events=9',
    ]) expect(() => parseDemoOptions(params)).toThrow();
    expect(parseDemoOptions('?embed=connection').embed).toBe('connection');
    for (const params of [
      '?embed=unknown',
      '?embed=connection&route=/feed',
      '?embed=connection&tour=connection',
    ]) expect(() => parseDemoOptions(params)).toThrow();
    expect(parseDemoOptions('?scenario=feed&locale=fr').locale).toBe('fr');
    expect(parseDemoOptions('?scenario=feed&locale=zh-CN').locale).toBe('zh');
    expect(parseDemoOptions('?scenario=feed&locale=jp').locale).toBe('ja');
    for (const params of [
      '?route=//evil.test',
      '?route=/rankings',
      '?tour=unknown',
      '?scenario=unknown',
      '?instance=../other',
      '?locale=xx',
    ]) expect(() => parseDemoOptions(params)).toThrow();
  });
});
