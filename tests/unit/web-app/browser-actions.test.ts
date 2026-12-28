import { afterEach, expect, test, vi } from 'vitest';
import { ACTION_TYPE } from '@tests/shared/actions.ts';
import { ERROR_CODE } from '@tests/shared/errors.ts';
import { EVENT_KIND } from '@tests/shared/events.ts';
import { RPC } from '@tests/shared/rpc.ts';
import { defined } from '@tests/shared/assert.ts';
import type { Verdict } from '@tiktools/browser-inference';
import { manifests } from '@tiktools/browser-inference/models';
import { overlayAction } from '@tiktools/overlay-sdk';
import type { LiveAction, LiveEvent } from '@automation/behavior/types.ts';
import { defaultActionConfig } from '@automation/behavior/action-config.ts';
import { createHostedAutomation } from '@/web-app/hosted-automation.ts';
import { bonusId, moderationId, speechId } from '@/web-app/browser-action-ids.ts';
import { browserActions } from '@/web-app/browser-actions.ts';
import { hostedSnapshot, readRules, rulesId, rulesSchema, supportedAction } from '@/web-app/hosted-rules.ts';
import { inferenceEngine } from '@/web-app/inference-engine.ts';
import type { Extensions, WorkerResult } from '@/web-app/inference-plugins.ts';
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

const installed: Extensions = { enabled: () => true };
const low: Verdict = { severity: 'low', confidence: 0.99 };

function browserHost(mode = 'hide', extensions: Extensions = installed) {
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
    record, publish, notify, extensions, backend: { putDocument }, saved: vi.fn(), message: key => key,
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

test('only logging and points are built in, and saved presets still reject network and malformed config', () => {
  const snapshot = hostedSnapshot(readRules());
  expect(snapshot.actionTypes.map(type => type.id)).toEqual([ACTION_TYPE.coreLog, bonusId]);
  expect(snapshot.plugins).toEqual([]);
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

test('inference actions appear under their installed plugin and independent of Stage Alerts', () => {
  for (const plugin of Object.values(manifests)) {
    const snapshot = hostedSnapshot(readRules(), { enabled: id => id === plugin.id });
    expect(snapshot.plugins).toMatchObject([{
      installed: true, enabled: true, available: true, running: true,
      descriptor: { id: plugin.id, version: plugin.version, actionTypeIds: [plugin.webAction] },
    }]);
    expect(snapshot.actionTypes.filter(type => type.source.kind === 'plugin')).toMatchObject([{
      id: plugin.webAction, source: { kind: 'plugin', pluginId: plugin.id },
    }]);
  }
});

test('legacy actions stay editable for removal but cannot be created, enabled, tested or fired without installation', async () => {
  const { host, publish, putDocument } = browserHost('hide', { enabled: () => false });
  const record = defined(host.rules.actions.find(action => action.typeId === speechId), 'saved speech action');
  const unavailable = { code: ERROR_CODE.capabilityUnavailable };
  const action = { kind: 'action', record };
  const create = { ...action, record: { ...record, id: 'new' } };
  await expect(host.request(RPC.automationCreate, create)).rejects.toMatchObject(unavailable);
  await expect(host.request(RPC.automationTest, action)).rejects.toMatchObject(unavailable);
  await expect(host.request(RPC.automationFire, { record: rule })).rejects.toMatchObject(unavailable);
  expect(publish).not.toHaveBeenCalled();
  expect(putDocument).not.toHaveBeenCalled();

  const target = { kind: 'action', id: record.id };
  await host.request(RPC.automationDisable, target, { expectedRevision: '1' });
  await expect(host.request(RPC.automationEnable, target, { expectedRevision: '2' })).rejects.toMatchObject(unavailable);
  await host.request(RPC.automationDelete, target, { expectedRevision: '2' });
  expect(host.rules.actions.some(item => item.id === record.id)).toBe(false);
  expect(putDocument).toHaveBeenCalledTimes(2);
  host.close();
});

test('uninstalled legacy filters protect matching chat while unrelated rows still receive points and alerts', () => {
  const play = vi.fn();
  const classify = vi.fn();
  const { host, publish } = browserHost('hide', { enabled: () => false, play, classify });
  const admit = vi.fn(() => true);
  expect(host.observe(room, channel, message, admit)).toBeUndefined();
  expect(admit).not.toHaveBeenCalled();
  expect(publish).not.toHaveBeenCalled();
  host.observe(room, channel, { ...message, msgId: '2', comment: 'hello' }, admit);
  expect(admit).toHaveBeenCalledExactlyOnceWith(10);
  expect(publish).toHaveBeenCalledOnce();
  expect(classify).not.toHaveBeenCalled();
  expect(play).not.toHaveBeenCalled();
  host.close();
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

test('a low verdict releases a pending comment once to the feed, points, speech and its own overlay', async () => {
  const result = Promise.withResolvers<Verdict>();
  const play = vi.fn(async () => {});
  const classify = vi.fn(() => result.promise);
  const { host, publish, notify } = browserHost('hide', { ...installed, classify, play });
  const admit = vi.fn(() => true);
  const pending = host.observe(room, channel, message, admit);
  expect(host.observe(room, channel, message, admit)).toBeUndefined();
  expect(classify).toHaveBeenCalledExactlyOnceWith(message.comment);
  expect(admit).not.toHaveBeenCalled();
  expect(play).not.toHaveBeenCalled();
  expect(publish).not.toHaveBeenCalled();
  expect(notify).not.toHaveBeenCalled();

  result.resolve(low);
  expect(await pending).toEqual(new Set(['stage-alerts']));
  expect(admit).toHaveBeenCalledExactlyOnceWith(10);
  expect(publish).toHaveBeenCalledOnce();
  expect(play).toHaveBeenCalledExactlyOnceWith('Ana: promo', document.documentElement.lang, expect.any(AbortSignal));
  host.close();
});

test.each(['medium', 'high', 'error'] as const)('a %s classification preserves the explicit hide rule', async severity => {
  const play = vi.fn();
  const classify = vi.fn(async (): Promise<Verdict> => {
    if (severity === 'error') throw new Error('Classifier busy');
    return { severity, confidence: 0.9 };
  });
  const { host, publish, notify } = browserHost('hide', { ...installed, classify, play });
  const admit = vi.fn(() => true);
  expect(await host.observe(room, channel, message, admit)).toBeUndefined();
  expect(classify).toHaveBeenCalledOnce();
  expect(admit).not.toHaveBeenCalled();
  expect(play).not.toHaveBeenCalled();
  expect(publish).not.toHaveBeenCalled();
  expect(JSON.stringify(notify.mock.calls)).not.toContain(message.comment);
  host.close();
});

test('a pending verdict rechecks the reward cooldown after another chat message is admitted', async () => {
  const result = Promise.withResolvers<Verdict>();
  const classify = vi.fn(() => result.promise);
  const { host, publish } = browserHost('hide', { ...installed, classify, play: async () => {} });
  const admit = vi.fn(() => true);
  const pending = host.observe(room, channel, message, admit);
  host.observe(room, channel, { ...message, msgId: '2', comment: 'hello' }, admit);
  expect(classify).toHaveBeenCalledExactlyOnceWith(message.comment);
  result.resolve(low);
  expect(await pending).toEqual(new Set());
  expect(admit.mock.calls).toEqual([[10], [0]]);
  expect(publish).toHaveBeenCalledOnce();
  host.close();
});

test('disconnect discards late verdicts before they can enter a new session', async () => {
  const result = Promise.withResolvers<Verdict>();
  const play = vi.fn();
  const { host, publish, notify } = browserHost('hide', { ...installed, classify: () => result.promise, play });
  const admit = vi.fn(() => true);
  const pending = host.observe(room, channel, message, admit);
  host.disconnect();
  result.resolve(low);
  expect(await pending).toBeUndefined();
  expect(admit).not.toHaveBeenCalled();
  expect(play).not.toHaveBeenCalled();
  expect(publish).not.toHaveBeenCalled();
  expect(notify).not.toHaveBeenCalled();
  host.close();
});

function startModeration() {
  class ModelWorker {
    onmessage?: (event: MessageEvent<WorkerResult>) => void;
    postMessage = vi.fn();
    terminate = vi.fn();
    reply(data: WorkerResult) {
      this.onmessage?.(new MessageEvent('message', { data }));
    }
  }
  const worker = new ModelWorker();
  vi.stubGlobal('Worker', vi.fn(function () {
    return worker;
  }));
  const model = inferenceEngine('moderation');
  model.load();
  worker.reply('ready');
  return { model, worker };
}

test('a rejected token budget keeps the filter and leaves the model ready for the next message', async () => {
  const { model, worker } = startModeration();
  const { host, publish } = browserHost('hide', { ...installed, classify: model.classify });
  const admit = vi.fn(() => true);
  const pending = host.observe(room, channel, message, admit);
  worker.reply('skipped');
  expect(await pending).toBeUndefined();
  expect(admit).not.toHaveBeenCalled();
  expect(publish).not.toHaveBeenCalled();
  expect(model.state).toMatchObject({ busy: false, ready: true, failed: false });

  const next = model.classify('hello');
  worker.reply(low);
  expect(await next).toEqual(low);
  model.unload();
  host.close();
});

test('a busy model keeps the filter in effect without queuing comments and unloading rejects its last request', async () => {
  const { model, worker } = startModeration();
  const { host, publish } = browserHost('hide', { ...installed, classify: model.classify });
  const admit = vi.fn(() => true);
  const pending = host.observe(room, channel, message, admit);
  expect(model.state.busy).toBe(true);
  expect(await host.observe(room, channel, { ...message, msgId: '2' }, admit)).toBeUndefined();
  expect(worker.postMessage).toHaveBeenCalledTimes(2);

  model.unload();
  worker.reply(low);
  expect(await pending).toBeUndefined();
  expect(model.state).toMatchObject({ busy: false, ready: false });
  expect(worker.terminate).toHaveBeenCalledOnce();
  expect(admit).not.toHaveBeenCalled();
  expect(publish).not.toHaveBeenCalled();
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

test('neural speech shares the bounded queue and never falls through to device speech after a model error', async () => {
  const { speak } = device();
  const active = Promise.withResolvers<void>();
  const play = vi.fn(() => active.promise);
  const queue = speechQueue({ ...installed, play });
  const session = new AbortController();
  const pending = [1, 2, 3].map(n => queue(String(n), session.signal, 'en'));
  expect(await queue('four', session.signal, 'en')).toContain('queue is full');
  expect(play).toHaveBeenCalledExactlyOnceWith('1', 'en', session.signal);
  session.abort();
  active.reject(new Error('Model stopped'));
  await Promise.all(pending);
  expect(play).toHaveBeenCalledOnce();
  expect(speak).not.toHaveBeenCalled();
});
