import { registerRelayFields, relaySample } from '@/web-app/relay-fields.ts';
import { fieldsForTrigger } from '@automation/behavior/fields.ts';
import { EVENT_KIND } from '@tests/shared/events.ts';
import { RPC } from '@tests/shared/rpc.ts';
import { defined } from '@tests/shared/index.ts';
import { ERROR_CODE } from '@tests/shared/errors.ts';
import { expect, test, vi } from 'vitest';
import { STAGE_ALERTS_PLUGIN_ID } from '@/web-app/plugins.ts';
import { firstCaption, firstProject } from '@/web-app/stage-target.ts';
import { overlayAction } from '@tiktools/overlay-sdk';
import type { LiveAction, LiveEvent } from '@automation/behavior/types.ts';
import { createHostedAutomation } from '@/web-app/hosted-automation.ts';
import { allPacks, exportableProfile } from '@/web-app/profile-changes.ts';
import { instantiateProfile, parseRuleProfileImport } from '@/entities/rule-template/lib/rule-profiles.ts';
import { hostedSnapshot, readRules, rulesId, rulesSchema, supportedEvent } from '@/web-app/hosted-rules.ts';
import { WebBackendError, type CloudRecord } from '@/web-app/api/backend-client.ts';

const chat = EVENT_KIND.liveChat;
const action: LiveAction = {
  schemaVersion: 2, id: 'welcome', name: 'Welcome', enabled: true, typeId: overlayAction,
  config: { document: 'main', text: "{{globals.empty || 'Hi'}} {{ event.user.nickname || globals.fallback }}" },
};
const rule: LiveEvent = {
  schemaVersion: 1, id: 'greet', name: 'Greet', enabled: true, trigger: chat,
  filters: [], cooldownMs: 0, cooldownScope: 'user', actionIds: [action.id], runMode: 'all',
};
const message = {
  msgId: '123', type: 'chat', isHistory: false, user: { uniqueId: 'viewer', nickname: 'Ada' }, comment: 'hi',
} as const;

test('the editor selects the main alias for an explicit first project without modifying the saved action', () => {
  const workspace = readRules();
  workspace.stage = true;
  workspace.actions.push({ ...action, config: { ...action.config, document: firstProject } });
  const snapshot = hostedSnapshot(workspace);
  expect(defined(snapshot.actions[0], 'editor action').config.document).toBe('main');
  expect(defined(workspace.actions[0], 'saved action').config.document).toBe(firstProject);
});

function setup(schema = rulesSchema) {
  const publish = vi.fn(async () => {});
  const saved = vi.fn();
  const notify = vi.fn();
  const workspace = readRules();
  workspace.stage = true;
  workspace.actions.push(action);
  workspace.events.push(rule);
  workspace.variables.fallback = { type: 'text', value: 'friend' };
  const record = { id: rulesId, revision: 4, document: { schema, workspace } };
  const putDocument = vi.fn(async (id: string, base: number, document: Record<string, unknown>): Promise<CloudRecord> =>
    ({ id, revision: base + 1, document }));
  const host = createHostedAutomation({ record, publish, saved, notify, message: key => key, backend: { putDocument } });
  return { host, publish, saved, notify, putDocument };
}

test('restoring rules retains installed plugins, disables triggers and refuses stale replacements', async () => {
  const { host, publish, putDocument } = setup();
  await host.restore({ ...host.rules, stage: false }, 4);
  expect(host.rules.stage).toBe(true);
  expect(host.rules.events[0]?.enabled).toBe(false);
  host.observe('room', 'channel', message);
  expect(publish).not.toHaveBeenCalled();
  await expect(host.restore(readRules(), 4)).rejects.toMatchObject({ code: ERROR_CODE.revisionConflict });
  expect(putDocument).toHaveBeenCalledTimes(1);
  host.close();
});

test('action and event previews do not publish or borrow a sample viewer for custom input', async () => {
  const { host, publish } = setup();
  const event = { type: chat, data: { comment: 'hey' } };
  const preview = await host.request(RPC.automationTest, { kind: 'action', record: action, event });
  expect(preview.result).toMatchObject({ summary: 'Hi friend' });
  const params = { kind: 'event', record: rule, event };
  const match = await host.request(RPC.automationTest, params);
  expect(match.result).toMatchObject({ eventName: chat, summary: 'Hi friend' });
  expect(publish).not.toHaveBeenCalled();
  await host.request(RPC.automationFire, params);
  expect(publish).toHaveBeenCalledExactlyOnceWith('stage-alerts', {
    kind: 'test', signal: 'chat', text: 'Hi friend',
  }, expect.any(AbortSignal));
  host.close();
});

test('a caption-only account can route a rule without granting Stage or arbitrary project IDs', async () => {
  const workspace = readRules();
  const caption = { ...action, config: { ...action.config, document: firstCaption } };
  workspace.actions.push(caption);
  workspace.events.push(rule);
  const publish = vi.fn(async () => {});
  const targets = [{ id: firstCaption }];
  const host = createHostedAutomation({
    record: { id: rulesId, revision: 1, document: { schema: rulesSchema, workspace } },
    publish, saved: vi.fn(), notify: vi.fn(), message: key => key,
    backend: { putDocument: vi.fn() },
    extensions: { enabled: () => false, overlays: () => targets },
  });
  const snapshot = await host.request(RPC.automationSnapshot, {});
  expect(snapshot.result).toMatchObject({
    actionTypes: expect.arrayContaining([expect.objectContaining({
      id: overlayAction, source: { kind: 'plugin', pluginId: STAGE_ALERTS_PLUGIN_ID },
    })]),
  });
  host.observe('room', 'channel', message);
  expect(publish).toHaveBeenCalledExactlyOnceWith(firstCaption, {
    kind: 'alert', signal: 'chat', text: 'Hi Ada',
  }, expect.any(AbortSignal));
  const record = { ...caption, id: 'missing', config: { ...caption.config, document: firstCaption + '-9' } };
  await expect(host.request(RPC.automationCreate, { kind: 'action', record }))
    .rejects.toMatchObject({ code: ERROR_CODE.capabilityUnavailable });
  host.close();
});

test('live rules claim only matching projects and suppress replay across reconnects', async () => {
  const { host, publish, notify } = setup();
  const routed = host.observe('room', 'channel', message);
  expect(routed).toEqual(new Set(['stage-alerts']));
  expect(publish).toHaveBeenCalledExactlyOnceWith('stage-alerts', {
    kind: 'alert', signal: 'chat', text: 'Hi Ada',
  }, expect.any(AbortSignal));
  await vi.waitFor(() => expect(notify).toHaveBeenCalledTimes(1));
  host.disconnect();
  expect(host.observe('room', 'channel', message)).toBeUndefined();
  expect(host.observe('room', 'channel', { ...message, type: 'member' })).toEqual(new Set());
  expect(publish).toHaveBeenCalledTimes(1);
  host.close();
});

test('invalid field groups and local secrets never reach the cloud', async () => {
  const { host, putDocument } = setup();
  const condition = { path: 'event.data.streakable', operator: 'is-false', value: '' };
  expect(supportedEvent({ ...rule, anyOf: [[condition]] })).toBe(false);
  const result = await host.request(RPC.globalsTypedList, {});
  expect(result.result).toHaveProperty('revision');
  const params = { expectedRevision: '4'.padStart(64, '0'), variables: { hidden: { type: 'secret', value: 'local' } } };
  await expect(host.request(RPC.globalsTypedReplace, params)).rejects.toMatchObject({ code: 'invalid_params' });
  expect(putDocument).not.toHaveBeenCalled();
  host.close();
});

test('a rapid points edit and undo commit in order and a conflict preserves the confirmed copy', async () => {
  const { host, putDocument, saved } = setup();
  const initial = { ...host.rules.rates };
  const changed = { ...initial, chat: 2 };
  const first = host.saveRates(changed);
  const second = host.saveRates(initial);
  await Promise.all([first, second]);
  expect(putDocument.mock.calls.map(call => call[1])).toEqual([4, 5]);
  expect(host.rules.rates).toEqual(initial);
  putDocument.mockRejectedValueOnce(new WebBackendError(409, 'stale'));
  await expect(host.saveRates(changed)).rejects.toMatchObject({ code: ERROR_CODE.revisionConflict });
  expect(saved).toHaveBeenCalledTimes(2);
  expect(host.rules.rates).toEqual(initial);
  host.close();
});

test('a late write cannot restore a closed account', async () => {
  const { host, putDocument, saved } = setup();
  const pending = Promise.withResolvers<CloudRecord>();
  putDocument.mockReturnValueOnce(pending.promise);
  const write = host.installStage();
  await vi.waitFor(() => expect(putDocument).toHaveBeenCalledTimes(1));
  host.close();
  pending.resolve({ id: rulesId, revision: 5, document: {} });
  await expect(write).rejects.toMatchObject({ code: 'cancelled' });
  expect(saved).not.toHaveBeenCalled();
});

test('a newer workspace remains intact when points change in an older web app', async () => {
  const { host, putDocument } = setup('automation/future');
  await expect(host.saveRates(host.rules.rates)).rejects.toMatchObject({ code: 'protocol' });
  expect(putDocument).not.toHaveBeenCalled();
  host.close();
});

test('a pre-profile account keeps its rules and upgrades only on the next confirmed edit', async () => {
  const workspace = { actions: [action], events: [rule], variables: {}, stage: true, rates: readRules().rates };
  const record = { id: rulesId, revision: 7, document: { schema: 'automation/v1', workspace } };
  const putDocument = vi.fn(async (id: string, base: number, document: Record<string, unknown>) =>
    ({ id, revision: base + 1, document }));
  const host = createHostedAutomation({
    record, backend: { putDocument }, publish: vi.fn(), saved: vi.fn(), notify: vi.fn(), message: k => k,
  });
  expect(host.rules.profiles).toEqual({ activeId: 'default', packs: [] });
  expect(putDocument).not.toHaveBeenCalled();
  await host.changeProfile({ operation: 'create-profile', id: 'next', name: 'Next', description: '' });
  expect(putDocument).toHaveBeenCalledWith(rulesId, record.revision, {
    schema: 'automation/v2', workspace: { ...workspace, profiles: host.rules.profiles },
  });
  expect(host.rules.profiles.activeId).toBe('next');
  host.close();
});

test('a missing profile catalog cannot activate every rule in a versioned document', async () => {
  const workspace = { actions: [action], events: [rule], variables: {}, stage: true, rates: readRules().rates };
  const record = { id: rulesId, revision: 7, document: { schema: rulesSchema, workspace } };
  const publish = vi.fn();
  const putDocument = vi.fn();
  const host = createHostedAutomation({
    record, backend: { putDocument }, publish, saved: vi.fn(), notify: vi.fn(), message: k => k,
  });
  host.observe('room', 'channel', message);
  expect(publish).not.toHaveBeenCalled();
  await expect(host.saveRates(host.rules.rates)).rejects.toMatchObject({ code: 'protocol' });
  expect(putDocument).not.toHaveBeenCalled();
  host.close();
});

test('a new document starts above the account deletion floor', async () => {
  const putDocument = vi.fn(async (id: string, base: number, document: Record<string, unknown>) =>
    ({ id, revision: base ? base + 1 : 12, document }));
  const host = createHostedAutomation({
    backend: { putDocument }, publish: vi.fn(), saved: vi.fn(), notify: vi.fn(), message: k => k,
  });
  await host.installStage();
  await host.changeProfile({ operation: 'create-profile', id: 'show', name: 'Show', description: '' });
  expect(putDocument.mock.calls.map(call => call[1])).toEqual([0, 12]);
  host.close();
});

test('a profile switch scopes live effects and preserves disabled records across switches', async () => {
  const { host, publish, putDocument } = setup();
  await host.changeProfile({ operation: 'duplicate-profile', id: 'default', name: 'Copy' });
  const copy = defined(host.rules.profiles.packs[0], 'duplicate');
  expect(copy.actionIds).not.toContain(action.id);
  expect(copy.eventIds).not.toContain(rule.id);
  expect(host.observe('room', 'channel', message)).toEqual(new Set());
  expect(publish).not.toHaveBeenCalled();
  await host.changeProfile({ operation: 'rename-profile', id: copy.id, name: 'Second' });
  await host.changeProfile({ operation: 'switch-profile', id: 'default' });
  host.observe('room', 'channel', { ...message, msgId: '124' });
  expect(publish).toHaveBeenCalledTimes(1);
  await host.changeProfile({ operation: 'switch-profile', id: copy.id });
  host.observe('room', 'channel', { ...message, msgId: '125' });
  expect(publish).toHaveBeenCalledTimes(1);
  expect(host.rules.profiles.packs[0]?.name).toBe('Second');
  await host.changeProfile({ operation: 'delete-profile', id: copy.id });
  expect(host.rules.profiles).toEqual({ activeId: 'default', packs: [] });
  expect(host.rules.actions).toEqual([action]);
  expect(host.rules.events).toEqual([rule]);
  expect(putDocument).toHaveBeenCalledTimes(5);
  host.close();
});

test('portable profile import remaps records in one write and rejects incompatible actions before upload', async () => {
  const { host, putDocument } = setup();
  const pack = defined(allPacks(host.rules)[0], 'default profile');
  const file = defined(exportableProfile(host.rules, pack, 'Default'), 'exported file');
  const parsed = defined(parseRuleProfileImport(file).profile, 'imported profile');
  const entries = instantiateProfile(parsed);
  const profile = { id: parsed.id, name: parsed.name, description: parsed.description };
  await host.changeProfile({ operation: 'import-profile', profile, entries });
  expect(host.rules.profiles.activeId).toBe(profile.id);
  const imported = defined(host.rules.events[1], 'imported event');
  expect(imported.enabled).toBe(false);
  expect(imported.actionIds).toEqual([host.rules.actions[1]?.id]);
  expect(imported.actionIds).not.toContain(action.id);
  const unsafe = [{ actions: [{ ...action, typeId: 'core.script' }], event: rule }];
  await expect(host.changeProfile({ operation: 'import-profile', profile, entries: unsafe })).rejects.toThrow();
  expect(putDocument).toHaveBeenCalledTimes(1);
  host.close();
});

test('export rejects orphaned actions and event templates exceeding the import limit', () => {
  const data = readRules();
  data.actions = Array.from({ length: 9 }, (_, i) => ({ ...action, id: 'a' + i }));
  data.events = [{ ...rule, actionIds: ['a0'] }];
  const pack = defined(allPacks(data)[0], 'default profile');
  expect(exportableProfile(data, pack, 'Default')).toBeUndefined();
  data.events = [{ ...rule, actionIds: pack.actionIds }];
  expect(exportableProfile(data, pack, 'Default')).toBeUndefined();
});

test('only an accepted Kick reward publishes one alert and its input never becomes a chat command', () => {
  const { host, publish } = setup();
  const reward = {
    ...message, type: 'redemption', cost: 25, rewardTitle: 'Wave', comment: '!hello',
  } as const;
  const notice = {
    ...rule, id: 'reward', trigger: EVENT_KIND.liveRoomNotice,
    filters: [
      { path: 'event.data.content', operator: 'eq-text', value: reward.rewardTitle },
      { path: 'event.data.cost', operator: 'gte', value: '25' },
      { path: 'event.data.comment', operator: 'contains', value: 'hello' },
    ],
  } as const;
  host.rules.events.push({ ...notice, filters: [...notice.filters] });
  const room = 'kick:22';
  host.observe(room, 'channel', { ...reward, status: 'pending', msgId: 'before' });
  host.observe(room, 'channel', { ...reward, status: 'rejected', msgId: 'denied' });
  host.observe(room, 'channel', { ...reward, status: 'accepted', cost: 24, msgId: 'too-cheap' });
  expect(publish).not.toHaveBeenCalled();
  host.observe(room, 'channel', { ...reward, status: 'accepted' });
  host.observe(room, 'channel', { ...reward, status: 'accepted' });
  expect(publish).toHaveBeenCalledOnce();
  host.close();
});

test('hosted field overrides end with the workspace and gift samples reflect the rule currency', () => {
  const reward = EVENT_KIND.liveRoomNotice;
  const gift = EVENT_KIND.liveGift;
  const before = fieldsForTrigger(reward);
  const release = registerRelayFields();
  try {
    expect(fieldsForTrigger(reward)).toContainEqual(expect.objectContaining({ path: 'event.data.cost', kind: 'number' }));
    expect(relaySample(gift).data).not.toHaveProperty('giftAmount');
    const filters = [{ path: 'event.data.giftAmount', operator: 'eq-text', value: '500' }] as const;
    const sample = relaySample(gift, { ...rule, trigger: gift, filters: [...filters] });
    expect(sample.data).toMatchObject({ giftAmount: '500', comment: 'Hello!' });
    expect(sample.data).not.toHaveProperty('diamondCount');
  } finally {
    release();
  }
  expect(fieldsForTrigger(reward)).toEqual(before);
});
