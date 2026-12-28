import { expect, test, vi } from 'vitest';
import { defaults } from '@tiktools/stage-alerts';
import { overlayAction } from '@tiktools/overlay-sdk';
import { WebBackendError, type CloudRecord } from '@/web-app/api/backend-client.ts';
import { createDocumentFiles, type DocumentFiles } from '@/web-app/document-files.ts';
import { createHostedAutomation } from '@/web-app/hosted-automation.ts';
import { readRules, rulesId, rulesSchema } from '@/web-app/hosted-rules.ts';
import { firstProject, openStageRecord, projectDocument } from '@/web-app/stage-projects.ts';
import { firstCaption } from '@/web-app/stage-target.ts';
import { defined } from '@tests/shared/index.ts';

const preferences = {
  id: 'preferences', revision: 8, document: { schema: 'preferences/v1', theme: 'dark', reduced_motion: false },
};

function setup(records: CloudRecord[]) {
  const write = vi.fn(async (_row: CloudRecord) => {});
  const putDocument = vi.fn(async (id: string, base: number, document: Record<string, unknown>) =>
    ({ id, revision: base + 1, document }));
  const rulesChanged = vi.fn();
  const account = createHostedAutomation({
    backend: { putDocument }, record: records.find(row => row.id === rulesId),
    publish: vi.fn(), saved: vi.fn(), notify: vi.fn(), message: value => value,
  });
  let active = true;
  const files = createDocumentFiles({
    records: () => records, owner: () => active ? account : undefined, locale: () => 'en',
    write, rulesChanged,
  });
  function close() {
    active = false;
    account.close();
  }
  return { files, write, putDocument, rulesChanged, close };
}

function review(files: DocumentFiles, record: CloudRecord) {
  const result = files.review(JSON.stringify(record));
  if (typeof result === 'string') throw new Error(result);
  return result;
}

test('downloads only known fields and reviews a foreign revision against the signed-in account', async () => {
  const { files, write, close } = setup([preferences]);
  const text = files.download(preferences);
  expect(JSON.parse(text)).toEqual(preferences);
  expect(files.rows.value[0]?.bytes).toBe(new TextEncoder().encode(text).length);
  const result = review(files, { ...preferences, revision: 50 });
  expect(write).not.toHaveBeenCalled();
  expect(result.target).toEqual({ id: preferences.id, revision: preferences.revision });
  expect(await result.apply()).toBe('saved');
  expect(await result.apply()).toBe('conflict');
  expect(write).toHaveBeenCalledExactlyOnceWith(preferences);
  close();
});

test('a cloud conflict or session change ends the review without retrying with another revision', async () => {
  const { files, write, close } = setup([preferences]);
  write.mockRejectedValueOnce(new WebBackendError(409, 'changed'));
  const stale = review(files, preferences);
  expect(await stale.apply()).toBe('conflict');
  const abandoned = review(files, preferences);
  close();
  expect(await abandoned.apply()).toBe('conflict');
  expect(write).toHaveBeenCalledTimes(1);
  expect(() => files.download(preferences)).toThrow();
});

test('unknown formats and plugin selections stay visible without exposing an install or transfer path', () => {
  const plugin = {
    schema: 'plugin-selection/v1', plugin_id: 'tts', version: '1.2.3', enabled: true,
  };
  const selection = { id: 'web-plugin-tts', revision: 1, document: plugin };
  const newer = { ...preferences, document: { schema: 'preferences/v3' } };
  const { files, write, close } = setup([selection, newer]);
  expect(files.rows.value[0]?.plugin).toEqual({ name: 'Local TTS', version: plugin.version, enabled: true });
  expect(files.rows.value[1]?.kind).toBeUndefined();
  expect(() => files.download(selection)).toThrow();
  expect(() => files.download(newer)).toThrow();
  expect(files.review(JSON.stringify(selection))).toBe('invalid');
  expect(files.review(JSON.stringify(preferences))).toBe('invalid');
  expect(write).not.toHaveBeenCalled();
  close();
});

test('rejects malformed, oversized and extended documents before offering a save', () => {
  const { files, write, close } = setup([]);
  const document = { ...preferences.document, token: 'private' };
  expect(files.review('{')).toBe('invalid');
  expect(files.review(' '.repeat(files.fileLimit) + JSON.stringify(preferences))).toBe('invalid');
  expect(files.review(JSON.stringify({ ...preferences, document }))).toBe('invalid');
  expect(files.review(JSON.stringify({ ...preferences, session: 'private' }))).toBe('invalid');
  expect(write).not.toHaveBeenCalled();
  close();
});

test('a restored overlay keeps its scene but receives a fresh ID without a browser-source link', async () => {
  const settings = { ...defaults(), document: firstProject };
  const document = projectDocument({ settings, trigger: 'follow' });
  const original = { id: firstProject, revision: 2, document };
  const { files, write, close } = setup([original]);
  const result = review(files, original);
  const id = firstProject + '-2';
  expect(result.target).toEqual({ id, revision: 0 });
  expect(await result.apply()).toBe('saved');
  const [saved] = defined(write.mock.calls[0], 'cloud write');
  expect(openStageRecord(saved, 'en')).toEqual({ settings: { ...settings, document: id }, trigger: 'follow' });
  expect(saved.document).not.toHaveProperty('token');
  close();
});

test('caption imports stay in their own project family and reject unreviewed components', async () => {
  const settings = { ...defaults(), document: firstCaption };
  const document = projectDocument({ settings, trigger: 'chat' });
  const original = { id: firstCaption, revision: 2, document };
  const { files, write, close } = setup([original]);
  const result = files.review(files.download(original));
  if (typeof result === 'string') throw Error(result);
  expect(result.target).toEqual({ id: firstCaption + '-2', revision: 0 });
  expect(await result.apply()).toBe('saved');
  const [saved] = defined(write.mock.calls[0], 'caption write');
  const overlay = openStageRecord(saved, 'en');
  expect(overlay?.trigger).toBe('chat');
  expect(overlay?.settings.chat.message).toBe(settings.chat.message);
  const first = defined(document.stage.scenes[0], 'first scene');
  const layer = defined(first.layers[0], 'message');
  layer.component = 'unreviewed';
  expect(files.review(JSON.stringify(original))).toBe('invalid');
  close();
});

test('rules use the normal cloud queue without installing plugins or accepting secret config', async () => {
  const { files, write, putDocument, rulesChanged, close } = setup([]);
  const workspace = { ...readRules(), stage: true };
  const record = { id: rulesId, revision: 1, document: { schema: rulesSchema, workspace } };
  const result = review(files, record);
  expect(await result.apply()).toBe('saved');
  expect(putDocument).toHaveBeenCalledExactlyOnceWith(rulesId, 0, { schema: rulesSchema, workspace: readRules() });
  expect(rulesChanged).toHaveBeenCalledTimes(1);
  expect(write).not.toHaveBeenCalled();
  const action = {
    schemaVersion: 2 as const,
    id: 'show', name: 'Show', typeId: overlayAction, enabled: true, config: { text: 'Hello', document: 'main' },
  };
  workspace.actions.push(action);
  expect(files.review(JSON.stringify(record))).toBe('requiresStage');
  Object.assign(action, { privateKey: 'private' });
  expect(files.review(JSON.stringify(record))).toBe('invalid');
  close();
});

test('desktop Stage settings become a fresh cloud project without importing local paths or unknown fields', async () => {
  const { files, write, close } = setup([]);
  const draft = defaults();
  draft.follow.accent = 'gold';
  const result = files.review(JSON.stringify({ ...draft, privateNote: 'local only' }));
  if (typeof result === 'string') throw Error(result);
  expect(result.target).toEqual({ id: firstProject, revision: 0 });
  expect(result.preview).not.toContain('local only');
  expect(await result.apply()).toBe('saved');
  const [saved] = defined(write.mock.calls[0], 'imported Stage settings');
  expect(openStageRecord(saved, 'en')?.settings).toEqual({ ...draft, document: firstProject });
  draft.gift.image = 'file:///not-an-image';
  expect(files.review(JSON.stringify(draft))).toBe('invalid');
  close();
});
