import { expect, it, vi } from 'vitest';
import type { LiveEvent } from '@automation/behavior/types.ts';
import { V1_LIVE_INPUTS } from '@automation/contracts/migrations/v1/catalog.generated.ts';
import { winnerType } from '@demo/alerts/settings.ts';
import { overlayPreviewId } from '@demo/fixtures/catalog.ts';
import { indexDemoRules } from '@demo/runtime/automation-events.ts';
import { createDemoHost } from '@demo/runtime/host.ts';
import { TIKTOK_PROVIDER_ID } from '@/entities/connection/model/provider-manager.ts';
import { createControlClient } from '@/shared/api/control-client.ts';
import { ACTION_TYPE, EVENT_KIND, RPC } from '@tests/shared/index.ts';
import { createDemoFixture } from '../support/host.ts';

const action = {
  schemaVersion: 1, id: 'gift-log', name: 'Gift', enabled: true,
  typeId: ACTION_TYPE.coreLog, config: { message: '{{event.type}} {{match.gift}} {{event.user.nickname}}' },
};
const gift: LiveEvent = {
  schemaVersion: 1, id: 'gift-rule', name: 'Gift rule', enabled: true, trigger: EVENT_KIND.liveGift,
  filters: [], cooldownMs: 0, cooldownScope: 'global', actionIds: [action.id], runMode: 'all',
};
const platform = { path: 'event.platform', operator: 'eq', value: TIKTOK_PROVIDER_ID } as const;
const rose = { path: 'event.data.giftName', operator: 'eq', value: 'Rose', as: 'gift' } as const;
const firstGiftTick = 3;
const retired = { ...gift, trigger: EVENT_KIND.tiktokGift };
const rejected = { code: 'invalid_params' };

it('previews a command rule using a pinned sample and the actual comment in custom data', async () => {
  const { client, dispose } = createDemoFixture('feed');
  try {
    const record = { ...gift, trigger: EVENT_KIND.liveChat, filters: [
      { path: 'event.data.prefix', operator: 'eq-text', value: '/' },
      { path: 'event.data.command', operator: 'eq-text', value: 'play' },
    ] };
    const log = { ...action, config: { message: '{{event.data.command}} {{event.data.args}}' } };
    await client.call(RPC.automationCreate, { kind: 'action', record: log });
    const params = { kind: 'event', record };
    await expect(client.call(RPC.automationTest, params)).resolves.toMatchObject({
      eventSource: 'sample', eventData: { comment: '/play' }, status: 'ok',
    });
    const event = { data: { comment: '/PLAY Blue Moon', command: 'stop' } };
    await expect(client.call(RPC.automationTest, { ...params, event })).resolves.toMatchObject({
      eventSource: 'custom', summary: 'play Blue Moon', status: 'ok', pinned: [],
    });
    const fake = { data: { comment: 'hi', command: 'play', prefix: '/' } };
    await expect(client.call(RPC.automationFire, { record, event: fake })).resolves.toMatchObject({ draftMatched: false });
  } finally {
    dispose();
  }
});

it('keeps every retired input out of dispatch while indexing current and plugin topics in order', () => {
  const historical = V1_LIVE_INPUTS.map(({ legacyId }) => ({ ...gift, id: legacyId, trigger: legacyId }));
  const winner = { ...gift, id: 'winner', trigger: winnerType };
  const disabled = { ...gift, id: 'disabled', trigger: EVENT_KIND.liveChat, enabled: false };
  const index = indexDemoRules([...historical, winner, disabled, gift]);
  expect([...index.keys()]).toEqual([winnerType, EVENT_KIND.liveGift]);
  expect(index.get(EVENT_KIND.liveGift)).toEqual([gift]);
  expect(index.get(winnerType)).toEqual([winner]);
});

it('rejects active retired triggers before saving, replaying a native observation or running unrelated saved rules', async () => {
  const { host, client, dispose } = createDemoFixture('feed');
  try {
    await client.call(RPC.automationCreate, { kind: 'action', record: action });
    await expect(client.call(RPC.automationCreate, { kind: 'event', record: retired })).rejects.toMatchObject(rejected);
    const dormant = { ...retired, id: 'imported-draft', enabled: false };
    await client.call(RPC.automationCreate, { kind: 'event', record: dormant });
    await expect(client.call(RPC.automationEnable, { kind: 'event', id: dormant.id })).rejects.toMatchObject(rejected);
    await expect(client.call(RPC.automationFire, { record: dormant })).rejects.toMatchObject(rejected);
    for (let tick = 0; tick < firstGiftTick; tick++) host.step();
    await client.call(RPC.automationCreate, { kind: 'event', record: gift });
    await expect(client.call(RPC.automationUpdate, { kind: 'event', record: retired })).rejects.toMatchObject(rejected);
    const before = host.state.automationRuns.length;
    const trigger = retired.trigger;
    const record = { ...gift, id: 'draft' };
    const event = { type: trigger, platform: TIKTOK_PROVIDER_ID, data: { giftName: 'Rose' } };
    await expect(client.call(RPC.automationTest, { kind: 'event', record: retired })).rejects.toMatchObject(rejected);
    await expect(client.call(RPC.automationTest, { kind: 'action', record: action, trigger })).rejects.toMatchObject(rejected);
    await expect(client.call(RPC.automationTest, { kind: 'event', record, event })).rejects.toMatchObject(rejected);
    await expect(client.call(RPC.automationFire, { record: retired })).rejects.toMatchObject(rejected);
    await expect(client.call(RPC.automationFire, { record, trigger })).rejects.toMatchObject(rejected);
    await expect(client.call(RPC.automationFire, { record, event })).rejects.toMatchObject(rejected);
    expect(host.state.automationRuns).toHaveLength(before);
    await expect(client.call(RPC.automationFire, { record })).resolves.toMatchObject({ eventSource: 'live', matched: 2 });
  } finally {
    dispose();
  }
});

it('checks retired triggers on events without blocking unrelated action metadata', async () => {
  const { client, dispose } = createDemoFixture('feed');
  try {
    const padded = { ...retired, trigger: ' ' + retired.trigger + ' ' };
    await expect(client.call(RPC.automationCreate, { kind: 'event', record: padded })).rejects.toMatchObject(rejected);
    const record = { ...action, enabled: false, trigger: retired.trigger };
    await client.call(RPC.automationCreate, { kind: 'action', record });
    const target = { kind: 'action', id: record.id };
    await expect(client.call(RPC.automationEnable, target)).resolves.toMatchObject({ enabled: true });
    const updates = [{ ...target, enabled: true }];
    await expect(client.call(RPC.automationSetEnablement, { updates })).resolves.toMatchObject({ updated: 1 });
  } finally {
    dispose();
  }
});

it('keeps a restored historical rule readable but inert until explicitly converted', async () => {
  const { host, client, dispose } = createDemoFixture('feed');
  try {
    // Restore directly into the fixture to model an old snapshot, bypassing current authoring.
    const saved = host.state.automationSnapshot.events;
    if (!Array.isArray(saved)) throw new Error('Expected a simulated automation snapshot');
    saved.push({ ...retired });
    await client.call(RPC.automationCreate, { kind: 'action', record: action });
    await expect(client.call(RPC.automationSnapshot, {})).resolves.toMatchObject({ events: expect.arrayContaining([retired]) });
    for (let tick = 0; tick < firstGiftTick; tick++) host.step();
    expect(host.state.automationRuns.some(run => run.eventId === retired.id)).toBe(false);
    const target = { kind: 'event', id: retired.id };
    await client.call(RPC.automationDisable, target);
    await expect(client.call(RPC.automationEnable, target)).rejects.toMatchObject(rejected);
    const updates = [{ kind: 'action', id: action.id, enabled: false }, { ...target, enabled: true }];
    await expect(client.call(RPC.automationSetEnablement, { updates })).rejects.toMatchObject(rejected);
    await expect(client.call(RPC.automationSnapshot, {})).resolves.toMatchObject({
      actions: expect.arrayContaining([action]), events: expect.arrayContaining([{ ...retired, enabled: false }]),
    });

    const converted = { ...gift, filters: [rose, platform] };
    await client.call(RPC.automationUpdate, { ...target, record: converted });
    const record = { ...gift, id: 'draft', actionIds: [] };
    await expect(client.call(RPC.automationFire, { record })).resolves.toMatchObject({ matched: 2 });
    expect(host.state.automationRuns.at(-1)).toMatchObject({ eventId: converted.id, summary: EVENT_KIND.liveGift + ' Rose Sofía' });
  } finally {
    dispose();
  }
});

it('keeps saved rule order across edits and enablement changes, then fires the draft last', async () => {
  const { host, client, dispose } = createDemoFixture('feed');
  try {
    const draft = { ...gift, id: 'draft', enabled: false };
    const first = { ...gift, id: 'first', trigger: EVENT_KIND.liveChat };
    const second = { ...gift, id: 'second', filters: [platform] };
    const fire = async () => {
      const start = host.state.automationRuns.length;
      await client.call(RPC.automationFire, { record: draft, event: { platform: TIKTOK_PROVIDER_ID, data: {} } });
      return host.state.automationRuns.slice(start).map(run => run.eventId);
    };

    // Warm the index before creating the saved rules, then move a rule into the same topic.
    await client.call(RPC.automationCreate, { kind: 'action', record: action });
    expect(await fire()).toEqual([draft.id]);
    for (const record of [first, second, gift]) {
      await client.call(RPC.automationCreate, { kind: 'event', record });
    }
    expect(await fire()).toEqual([second.id, gift.id, draft.id]);
    await client.call(RPC.automationUpdate, { kind: 'event', record: { ...first, trigger: gift.trigger } });
    expect(await fire()).toEqual([first.id, second.id, gift.id, draft.id]);

    // Individual and batch writes must invalidate the same index.
    const target = { kind: 'event', id: second.id };
    await client.call(RPC.automationDisable, target);
    expect(await fire()).toEqual([first.id, gift.id, draft.id]);
    await client.call(RPC.automationEnable, target);
    expect(await fire()).toEqual([first.id, second.id, gift.id, draft.id]);
    await client.call(RPC.automationSetEnablement, { updates: [{ ...target, enabled: false }] });
    expect(await fire()).toEqual([first.id, gift.id, draft.id]);
    await client.call(RPC.automationSetEnablement, { updates: [{ ...target, enabled: true }] });
    expect(await fire()).toEqual([first.id, second.id, gift.id, draft.id]);
    await client.call(RPC.automationDelete, { kind: 'event', id: first.id });
    expect(await fire()).toEqual([second.id, gift.id, draft.id]);
  } finally {
    dispose();
  }
});

it('requires the configured provider and renders only canonical names after conversion', async () => {
  const { host, client, dispose } = createDemoFixture('feed');
  try {
    const spelling = { path: 'event.type', operator: 'eq', value: gift.trigger } as const;
    const scoped = { ...gift, id: 'scoped', filters: [spelling, rose, platform] };
    const current = { ...gift, filters: [spelling, rose] };
    const draft = { ...gift, id: 'draft', actionIds: [] };
    await client.call(RPC.automationCreate, { kind: 'action', record: action });
    for (const record of [scoped, current]) {
      await client.call(RPC.automationCreate, { kind: 'event', record });
    }

    const event = { data: { giftName: 'Rose' }, user: { nickname: 'Luna' } };
    const fire = async (source?: string) => {
      const start = host.state.automationRuns.length;
      await client.call(RPC.automationFire, { record: draft, event: { ...event, platform: source } });
      return host.state.automationRuns.slice(start).map(run => run.summary);
    };
    const canonical = EVENT_KIND.liveGift + ' Rose Luna';
    expect(await fire()).toEqual([canonical]);
    expect(await fire('other')).toEqual([canonical]);
    expect(await fire(TIKTOK_PROVIDER_ID)).toEqual([canonical, canonical]);
  } finally {
    dispose();
  }
});

it('evaluates OR filters and grouped provider guards before dispatching each fictional gift', async () => {
  const { host, client, dispose } = createDemoFixture('feed');
  try {
    await client.call(RPC.automationCreate, { kind: 'action', record: action });
    const scoped = { ...gift, matchMode: 'or', filters: [{ ...rose, value: 'Galaxy' }, rose], anyOf: [[platform]] };
    const foreign = { ...gift, id: 'foreign', anyOf: [[{ ...platform, value: 'other' }]] };
    for (const record of [scoped, foreign]) {
      await client.call(RPC.automationCreate, { kind: 'event', record });
    }
    for (let tick = 0; tick < firstGiftTick; tick++) host.step();
    const runs = host.state.automationRuns.filter(run => run.actionId === action.id);
    expect(runs).toMatchObject([
      { eventId: scoped.id, summary: EVENT_KIND.liveGift + ' Rose Sofía', eventData: { repeatCount: 1 } },
    ]);
  } finally {
    dispose();
  }
});

it('applies user cooldowns to the same viewer without silencing the next viewer', async () => {
  const { host, client, dispose } = createDemoFixture('feed');
  try {
    const record = { ...gift, trigger: EVENT_KIND.liveChat, cooldownMs: 60000, cooldownScope: 'user' };
    await client.call(RPC.automationCreate, { kind: 'action', record: action });
    await client.call(RPC.automationCreate, { kind: 'event', record });
    const secondLunaChat = 15;
    for (let tick = 0; tick < secondLunaChat; tick++) {
      host.step();
      await Promise.resolve();
    }
    const runs = host.state.automationRuns.filter(run => run.eventId === record.id);
    expect(runs.map(run => run.summary)).toEqual(
      ['Luna', 'Kai', 'Milo', 'Sofía', 'Leo'].map(name => EVENT_KIND.liveChat + '  ' + name),
    );
  } finally {
    dispose();
  }
});

it('routes matching canonical gifts to Stage once per fire and blocks retired previews', async () => {
  const onOverlayAlert = vi.fn();
  const host = createDemoHost('feed', 'es', { onOverlayAlert, loadStage: async () => 'stage' });
  const client = createControlClient({ transport: host.transport });
  client.attach();
  try {
    const spec = { kind: 'registry', id: overlayPreviewId };
    const { consentToken } = await client.call<{ consentToken: string }>(RPC.pluginsPackagesInspect, { spec });
    await client.call(RPC.pluginsPackagesInstall, { spec, consentToken });
    await vi.waitFor(() => expect(host.overlayInstalled()).toBe(true));
    const config = { document: 'prizes', text: '{{match.gift}} × {{event.data.repeatCount}}', durationMs: 3000 };
    const show = { ...action, typeId: ACTION_TYPE.overlayShowAlert, config };
    const record = { ...gift, anyOf: [[platform, rose]] };
    const event = { platform: TIKTOK_PROVIDER_ID, data: { giftName: 'Rose', repeatCount: 4 } };
    await client.call(RPC.automationCreate, { kind: 'action', record: show });
    await client.call(RPC.automationCreate, { kind: 'event', record });
    const fire = (source: string) => client.call(RPC.automationFire, {
      trigger: record.trigger, record, event: { ...event, platform: source },
    });
    await expect(client.call(RPC.automationFire, { record: retired, event })).rejects.toMatchObject(rejected);
    await expect(fire('other')).resolves.toMatchObject({ status: 'error', matched: 0, draftMatched: false });
    await expect(client.call(RPC.automationTest, {
      kind: 'event', record, event: { ...event, data: { giftName: 'Galaxy' } },
    })).resolves.toMatchObject({ status: 'error', eventSource: 'custom' });
    expect(onOverlayAlert).not.toHaveBeenCalled();
    for (let repeat = 0; repeat < 2; repeat++) {
      await expect(fire(TIKTOK_PROVIDER_ID)).resolves.toMatchObject({
        status: 'ok', eventSource: 'custom', matched: 1, draftMatched: true, eventData: event.data,
      });
    }
    expect(onOverlayAlert).toHaveBeenCalledTimes(2);
    expect(onOverlayAlert).toHaveBeenCalledWith(expect.objectContaining({
      kind: 'gift', document: 'prizes', text: 'Rose × 4',
    }), true);
    expect(new Set(onOverlayAlert.mock.calls.map(([alert]) => alert.eventId)).size).toBe(2);
  } finally {
    client.detach();
    host.dispose();
  }
});

it('replays compatible gifts, shapes only samples and clears old observations on room changes', async () => {
  const { host, client, dispose } = createDemoFixture('feed');
  try {
    await client.call(RPC.automationCreate, { kind: 'action', record: action });
    for (let tick = 0; tick < firstGiftTick; tick++) host.step();
    const preview = (value: string) => client.call(RPC.automationTest, {
      kind: 'event', record: { ...gift, filters: [{ ...rose, value }, platform] },
    });
    await expect(preview('Rose')).resolves.toMatchObject({ eventSource: 'live', pinned: [] });
    await expect(preview('Galaxy')).resolves.toMatchObject({
      eventSource: 'sample', eventData: { giftName: 'Galaxy', giftId: 'demo-galaxy' }, status: 'ok',
    });
    await expect(preview('Rose')).resolves.toMatchObject({ eventSource: 'live', eventData: { giftName: 'Rose' } });
    await client.call(RPC.liveConnect, { uniqueId: 'new_channel' });
    await expect(preview('Rose')).resolves.toMatchObject({ eventSource: 'sample' });
  } finally {
    dispose();
  }
});

it('preserves independent canonical rules and their provider restrictions', async () => {
  const { host, client, dispose } = createDemoFixture('feed');
  try {
    await client.call(RPC.automationCreate, { kind: 'action', record: action });
    const scoped = { ...gift, id: 'saved', filters: [platform] };
    await client.call(RPC.automationCreate, { kind: 'event', record: scoped });
    const event = { platform: 'other', data: { giftName: 'Rose' } };
    const disabled = { ...action, id: 'disabled', enabled: false };
    await client.call(RPC.automationCreate, { kind: 'action', record: disabled });
    const record = { ...gift, actionIds: [disabled.id, action.id], enabled: false };
    await expect(client.call(RPC.automationFire, { record, event })).resolves.toMatchObject({
      status: 'ok', draftMatched: true, matched: 1,
    });
    await expect(client.call(RPC.automationFire, {
      record: { ...record, filters: [{ ...rose, value: 'Galaxy' }] },
      event: { ...event, platform: TIKTOK_PROVIDER_ID },
    })).resolves.toMatchObject({ status: 'ok', draftMatched: false, matched: 1 });
    expect(host.state.automationRuns.map(run => run.eventId)).toEqual([gift.id, scoped.id]);
  } finally {
    dispose();
  }
});
