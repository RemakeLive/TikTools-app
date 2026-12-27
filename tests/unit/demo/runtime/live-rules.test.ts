import { expect, it, vi } from 'vitest';
import type { LiveEvent } from '@automation/behavior/types.ts';
import { overlayPreviewId } from '@demo/fixtures/catalog.ts';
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

it('evaluates OR filters and grouped provider guards before dispatching each fictional gift', async () => {
  const { host, client, dispose } = createDemoFixture('feed');
  try {
    await client.call(RPC.automationCreate, { kind: 'action', record: action });
    const scoped = { ...gift, matchMode: 'or', filters: [{ ...rose, value: 'Galaxy' }, rose], anyOf: [[platform]] };
    const foreign = { ...gift, id: 'foreign', anyOf: [[{ ...platform, value: 'other' }]] };
    const historical = { ...gift, id: 'historical', trigger: EVENT_KIND.tiktokGift, filters: [rose] };
    for (const record of [scoped, foreign, historical]) {
      await client.call(RPC.automationCreate, { kind: 'event', record });
    }
    for (let tick = 0; tick < firstGiftTick; tick++) host.step();
    const runs = host.state.automationRuns.filter(run => run.actionId === action.id);
    expect(runs).toMatchObject([
      { eventId: scoped.id, summary: EVENT_KIND.liveGift + ' Rose Sofía', eventData: { repeatCount: 1 } },
      { eventId: historical.id, summary: EVENT_KIND.tiktokGift + ' Rose Sofía' },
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

it.each([EVENT_KIND.liveGift, EVENT_KIND.tiktokGift])('routes matching %s gifts to Stage once per fire', async trigger => {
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
    const record = { ...gift, trigger, anyOf: [[platform, rose]] };
    const event = { platform: TIKTOK_PROVIDER_ID, data: { giftName: 'Rose', repeatCount: 4 } };
    await client.call(RPC.automationCreate, { kind: 'action', record: show });
    await client.call(RPC.automationCreate, { kind: 'event', record });
    const fire = (source: string) => client.call(RPC.automationFire, {
      trigger: record.trigger, record, event: { ...event, platform: source },
    });
    if (trigger === EVENT_KIND.tiktokGift) {
      await expect(fire('other')).rejects.toMatchObject({ code: 'invalid_params' });
    } else {
      await expect(fire('other')).resolves.toMatchObject({ status: 'error', matched: 0, draftMatched: false });
    }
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

it('preserves independent rules and rejects a conflicting provider on historical inputs', async () => {
  const { host, client, dispose } = createDemoFixture('feed');
  try {
    await client.call(RPC.automationCreate, { kind: 'action', record: action });
    const historical = { ...gift, id: 'saved', trigger: EVENT_KIND.tiktokGift };
    await client.call(RPC.automationCreate, { kind: 'event', record: historical });
    const event = { platform: 'other', data: { giftName: 'Rose' } };
    await expect(client.call(RPC.automationFire, { record: historical, event })).rejects.toMatchObject({
      code: 'invalid_params',
    });
    expect(host.state.automationRuns).toHaveLength(0);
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
    expect(host.state.automationRuns.map(run => run.eventId)).toEqual([gift.id, historical.id]);
  } finally {
    dispose();
  }
});
