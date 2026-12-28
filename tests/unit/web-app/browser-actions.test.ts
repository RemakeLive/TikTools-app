import { afterEach, expect, test, vi } from 'vitest';
import { ACTION_TYPE } from '@tests/shared/actions.ts';
import { EVENT_KIND } from '@tests/shared/events.ts';
import { RPC } from '@tests/shared/rpc.ts';
import { overlayAction } from '@tiktools/overlay-sdk';
import type { LiveAction, LiveEvent } from '@automation/behavior/types.ts';
import { defaultActionConfig } from '@automation/behavior/action-config.ts';
import { createHostedAutomation } from '@/web-app/hosted-automation.ts';
import { bonusId, moderationId, speechId } from '@/web-app/browser-action-ids.ts';
import { browserActions } from '@/web-app/browser-actions.ts';
import { hostedSnapshot, readRules, rulesId, rulesSchema, supportedAction } from '@/web-app/hosted-rules.ts';
import { speechQueue } from '@/web-app/speech-queue.ts';

const room = 'show';
const channel = 'creator';
const message = {
  type: 'chat', msgId: '1', user: { uniqueId: 'ana', nickname: 'Ana' }, isHistory: false, comment: 'promo',
} as const;
const filter = { path: 'event.data.comment', operator: 'contains', value: 'promo' } as const;
const rule: LiveEvent = {
  schemaVersion: 1, id: 'speak', name: 'Reaction', enabled: true, trigger: EVENT_KIND.liveChat, filters: [],
  runMode: 'all', cooldownMs: 5000, cooldownScope: 'global', actionIds: [bonusId, speechId, overlayAction],
};
const decision: LiveEvent = {
  ...rule, id: 'filter', name: 'Filter', actionIds: [moderationId], cooldownMs: 0, filters: [filter],
};

function browserHost(mode = 'hide') {
  const workspace = readRules();
  workspace.stage = true;
  workspace.events.push(rule, decision);
  for (const type of browserActions) {
    const config = type.id === moderationId ? { mode } : defaultActionConfig(type);
    workspace.actions.push({ schemaVersion: 2, id: type.id, name: type.id, enabled: true, typeId: type.id, config });
  }
  workspace.actions.push({
    schemaVersion: 2, id: overlayAction, name: 'Alert', enabled: true, typeId: overlayAction,
    config: { text: '{{ event.data.comment }}', document: 'main' },
  });
  const record = { id: rulesId, revision: 1, document: { schema: rulesSchema, workspace } };
  const putDocument = vi.fn(async (id: string, base: number, document: Record<string, unknown>) =>
    ({ id, revision: base + 1, document }));
  const publish = vi.fn(async () => {});
  const notify = vi.fn();
  const host = createHostedAutomation({
    record, publish, notify, backend: { putDocument }, saved: vi.fn(), message: key => key,
  });
  return { host, notify, publish, putDocument };
}

function device() {
  const local = { lang: 'en-US', localService: true };
  const remote = { lang: 'en', localService: false };
  const voices = vi.fn(() => [remote, local]);
  const speak = vi.fn();
  const cancel = vi.fn();
  const synth = Object.assign(new EventTarget(), { getVoices: voices, speak, cancel });
  vi.stubGlobal('speechSynthesis', synth);
  vi.stubGlobal('SpeechSynthesisUtterance', class {
    text: string;
    constructor(text: string) {
      this.text = text;
    }
  });
  return { local, remote, voices, synth, speak, cancel };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

test('browser presets work without Stage and reject network and malformed config', () => {
  const snapshot = hostedSnapshot(readRules());
  expect(snapshot.actionTypes.map(type => type.id)).toEqual([ACTION_TYPE.coreLog, speechId, moderationId, bonusId]);
  const base: LiveAction = { schemaVersion: 2, id: 'test', name: 'Test', enabled: true, typeId: speechId, config: {} };
  for (const type of browserActions) {
    expect(supportedAction({ ...base, typeId: type.id, config: defaultActionConfig(type) })).toBe(true);
  }
  expect(supportedAction({ ...base, config: { text: 'Hi', url: 'remote' } })).toBe(false);
  expect(supportedAction({ ...base, config: { text: '\u0085\uFEFF' } })).toBe(false);
  expect(supportedAction({ ...base, config: { text: 'a'.repeat(513) } })).toBe(false);
  expect(supportedAction({ ...base, typeId: ACTION_TYPE.coreFetch })).toBe(false);
  expect(supportedAction({ ...base, typeId: bonusId, config: { amount: '999' } })).toBe(false);
});

test('moderation requires explicit nonblank filters on every chat branch before upload', async () => {
  const { host, putDocument } = browserHost();
  const invalid = [
    { filters: [] },
    { filters: [{ ...filter, value: '' }] },
    { anyOf: [[{ ...filter, values: ['hi', '  '] }]] },
    { trigger: EVENT_KIND.liveLike },
    { cooldownMs: 1 },
    { runMode: 'random' },
  ];
  for (const change of invalid) {
    const record = { ...decision, ...change, id: 'new' };
    await expect(host.request(RPC.automationCreate, { kind: 'event', record })).rejects.toMatchObject({ code: 'invalid_params' });
  }
  expect(putDocument).not.toHaveBeenCalled();
  host.close();
});

test('later moderation stops dispatch, listener, text logs and points without consuming a cooldown', async () => {
  const { speak, local } = device();
  const { host, notify, publish } = browserHost();
  const admit = vi.fn(() => true);
  expect(host.observe(room, channel, message, admit)).toBeUndefined();
  expect(admit).not.toHaveBeenCalled();
  expect(publish).not.toHaveBeenCalled();
  expect(JSON.stringify(notify.mock.calls)).not.toContain(message.comment);
  const next = { ...message, msgId: '2', comment: 'hello' };
  expect(host.observe(room, channel, next, admit)).toEqual(new Set(['stage-alerts']));
  expect(host.observe(room, channel, next, admit)).toBeUndefined();
  expect(admit).toHaveBeenCalledExactlyOnceWith(10);
  expect(publish).toHaveBeenCalledTimes(1);
  await vi.waitFor(() => expect(speak).toHaveBeenCalledWith(expect.objectContaining({ voice: local, text: 'Ana: hello' })));
  host.close();
});

test('reconnecting restores visible rows once without repeating bonuses, alerts or hidden chat', () => {
  device();
  const { host, publish } = browserHost();
  const admit = vi.fn(() => true);
  const visible = { ...message, msgId: '2', comment: 'hello' };
  host.observe(room, channel, message, admit);
  host.observe(room, channel, visible, admit);
  expect(admit).toHaveBeenCalledExactlyOnceWith(10);
  host.disconnect();
  admit.mockClear();
  expect(host.observe(room, channel, message, admit)).toBeUndefined();
  expect(admit).not.toHaveBeenCalled();
  expect(host.observe(room, channel, visible, admit)).toBeUndefined();
  expect(host.observe(room, channel, visible, admit)).toBeUndefined();
  expect(admit).toHaveBeenCalledExactlyOnceWith(0);
  expect(publish).toHaveBeenCalledTimes(1);
  host.close();
});

test('mute preserves points, feed and alerts while suppressing speech across rules', async () => {
  const { speak } = device();
  const { host, publish } = browserHost('mute');
  const admit = vi.fn(() => true);
  host.observe(room, channel, message, admit);
  expect(admit).toHaveBeenCalledExactlyOnceWith(10);
  expect(publish).toHaveBeenCalledTimes(1);
  const params = { record: rule, event: { data: { comment: message.comment } } };
  await host.request(RPC.automationFire, params);
  expect(speak).not.toHaveBeenCalled();
  expect(publish).toHaveBeenCalledTimes(2);
  host.close();
});

test('dry runs do not speak and stopping a rule cancels the active voice and pending Fire', async () => {
  const { speak, cancel } = device();
  const { host } = browserHost();
  const params = { record: rule, event: { data: { comment: 'a'.repeat(300) } } };
  await host.request(RPC.automationTest, params);
  expect(speak).not.toHaveBeenCalled();
  const fired = host.request(RPC.automationFire, params);
  await vi.waitFor(() => expect(speak).toHaveBeenCalledTimes(1));
  expect(speak.mock.calls[0]?.[0].text).toHaveLength(240);
  await host.request(RPC.automationDisable, { kind: 'event', id: rule.id }, { expectedRevision: '1' });
  await expect(fired).rejects.toMatchObject({ code: 'cancelled' });
  expect(cancel).toHaveBeenCalledOnce();
  host.close();
});

test('speech waits for initial voice discovery and refuses remote fallback or queue overflow', async () => {
  const { voices, synth, remote, speak } = device();
  const queue = speechQueue();
  const session = new AbortController();
  voices.mockReturnValue([remote]);
  expect(await queue('test', session.signal, 'en')).toContain('No local voice');
  expect(speak).not.toHaveBeenCalled();
  voices.mockReturnValue([]);
  const pending = [1, 2, 3].map(n => queue(String(n), session.signal, 'en'));
  expect(await queue('four', session.signal, 'en')).toContain('queue is full');
  voices.mockReturnValue([{ lang: 'en', localService: true }]);
  synth.dispatchEvent(new Event('voiceschanged'));
  await vi.waitFor(() => expect(speak).toHaveBeenCalledTimes(1));
  session.abort();
  await Promise.all(pending);
  expect(speak).toHaveBeenCalledTimes(1);
});
