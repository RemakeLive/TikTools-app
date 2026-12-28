import { EVENT_KIND } from '@tests/shared/events.ts';
import { RPC } from '@tests/shared/rpc.ts';
import { ERROR_CODE } from '@tests/shared/errors.ts';
import { expect, test, vi } from 'vitest';
import { overlayAction } from '@tiktools/overlay-sdk';
import type { LiveAction, LiveEvent } from '@automation/behavior/types.ts';
import { createHostedAutomation } from '@/web-app/hosted-automation.ts';
import { readRules, rulesId, rulesSchema, supportedEvent } from '@/web-app/hosted-rules.ts';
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
