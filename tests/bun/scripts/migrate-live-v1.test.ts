import { expect, test } from 'bun:test';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { migrateDefinitions, migrateDocument, migrateFile, restoreFile } from '../../../scripts/tools/migrate-live-v1.ts';
import { recordOutcome } from '../../../src/automation/behavior/filter-simulation.ts';
import { normalizeEvent } from '../../../src/automation/behavior/schema.ts';
import { ACTION_TYPE, EVENT_KIND } from '../../shared/index.ts';

const chat = {
  id: 'scoped', trigger: EVENT_KIND.tiktokChat, enabled: true, name: 'Chat', actionIds: [],
  matchMode: 'or', filters: ['yes', 'ok'].map(value => ({ path: 'data.comment', operator: 'eq', value })),
};
const country = { path: 'user.country', operator: 'eq', value: 'PE' };
const provider = 'org.remakelive.tiktok';
const guard = { path: 'event.platform', operator: 'eq', value: provider };

test('already scoped rules and full templates keep the original filter positions', () => {
  const filters = [...Array(5).fill(country), guard, ...Array(6).fill(country)];
  const event = { trigger: chat.trigger, filters };
  const alternative = { ...chat, anyOf: [[country, guard], filters] };
  const { definitions, report } = migrateDefinitions({ events: [alternative], actions: [] });
  expect(report.changed).toEqual([chat.id]);
  expect(definitions.events).toEqual([{ ...alternative, trigger: EVENT_KIND.liveChat }]);
  const saved = normalizeEvent(definitions.events[0]);
  const data = { data: { comment: 'yes' }, user: { country: 'PE' } };
  expect(recordOutcome(saved, { ...data, platform: provider }).matched).toBe(true);
  expect(recordOutcome(saved, { ...data, platform: 'other' }).matched).toBe(false);
  expect(migrateDefinitions(definitions).report.changed).toEqual([]);

  const template = { templateVersion: 1, id: chat.id, actions: [], event };
  const result = migrateDocument(template);
  expect(result.definitions).toEqual({ ...template, event: { trigger: EVENT_KIND.liveChat, filters } });
  expect(migrateDocument(result.definitions).report.changed).toEqual([]);
});

test('nested exact type predicates keep their positions, captures and mandatory provider', () => {
  const own = { path: 'event.type', operator: 'eq', value: chat.trigger };
  const current = { ...own, value: EVENT_KIND.liveChat };
  const captured = { ...country, as: 'region' };
  const event = { name: chat.name, trigger: chat.trigger, filters: [guard, captured], anyOf: [[own], [country, own]] };
  const expected = { ...event, trigger: EVENT_KIND.liveChat, anyOf: [[current], [country, current]] };
  const input = { actions: [], events: [{ ...event, id: chat.id }] };
  const { definitions, report } = migrateDefinitions(input);
  expect(definitions.events).toEqual([{ ...expected, id: chat.id }]);
  expect(report.review).toEqual([]);
  expect(migrateDefinitions(definitions).definitions).toEqual(definitions);
  const saved = normalizeEvent(definitions.events[0]);
  const data = { type: EVENT_KIND.liveChat, user: { country: 'PE' } };
  expect(recordOutcome(saved, { ...data, platform: provider }).matched).toBe(true);
  expect(recordOutcome(saved, { ...data, platform: 'other' }).matched).toBe(false);

  const template = { templateVersion: 1, id: chat.id, actions: [], event };
  const result = migrateDocument(template, { templateGroups: true });
  expect(result.definitions).toEqual({ ...template, event: expected });
  expect(migrateDocument(template).report.review).toHaveLength(1);
  expect(input.events[0]?.anyOf[0]?.[0]?.value).toBe(chat.trigger);
});

test('a partial or ambiguous platform filter never qualifies as a mandatory guard', () => {
  const cases = [
    { filters: [country, guard], matchMode: 'or' },
    { filters: [guard, country], matchMode: 'invalid' },
    { filters: [guard, country, guard] },
    { filters: [guard], anyOf: [[guard, country]] },
    { filters: [{ path: 'event.type', operator: 'eq', value: chat.trigger, as: 'old' }] },
    { filters: [{ path: 'event.type', operator: 'eq', value: chat.trigger, values: ['other'] }] },
    { filters: [{ path: 'event.type', operator: 'eq', value: EVENT_KIND.liveChat }] },
    { filters: [{ path: 'event.type', operator: 'neq', value: chat.trigger }] },
    { filters: [{ ...guard, as: 'origin' }] },
    { filters: [{ ...guard, values: ['other'] }] },
    { filters: [{ ...guard, value: 'other' }] },
    { filters: [{ ...country, value: '{{event.type}}' }, guard] },
    { filters: [guard], authority: 'owner' },
    { anyOf: [[country, guard], [country]] },
    { anyOf: [[guard], []] },
  ];
  const events = cases.map((fields, index) => ({ trigger: chat.trigger, id: String(index), ...fields }));
  const { definitions, report } = migrateDefinitions({ events, actions: [] });
  expect(definitions.events).toEqual(events);
  expect(report.changed).toEqual([]);
  expect(report.review).toHaveLength(events.length);
});

test('migration keeps provider scope across OR branches and editor normalization', () => {
  const events = [{ ...chat, anyOf: [[country], [{ ...country, value: 'AR' }]] }];
  const { definitions, report } = migrateDefinitions({ actions: [], events });
  expect(report.changed).toEqual([chat.id]);
  const saved = normalizeEvent(definitions.events[0]);
  expect(saved.trigger).toBe(EVENT_KIND.liveChat);
  const matches = (platform: string, comment: string, country: string) =>
    recordOutcome(saved, { platform, data: { comment }, user: { country } }).matched;
  expect(matches(provider, 'yes', 'PE')).toBe(true);
  expect(matches(provider, 'ok', 'AR')).toBe(true);
  expect(matches(provider, 'no', 'AR')).toBe(false);
  expect(matches(provider, 'yes', 'FR')).toBe(false);
  expect(matches('acme.twitch', 'yes', 'PE')).toBe(false);
  expect(matches('', 'ok', 'AR')).toBe(false);
  expect(migrateDefinitions(definitions).definitions).toEqual(definitions);
  expect(events[0]?.trigger).toBe(EVENT_KIND.tiktokChat);
});

test('migrates question rules while retaining full filter groups, authority and ambiguous actions', () => {
  const actions = [{ id: 'shared', typeId: ACTION_TYPE.coreLog, config: { message: '{{ event.type }}' } }];
  const events = [
    { ...chat, id: 'question', trigger: EVENT_KIND.tiktokQuestion },
    { ...chat, id: 'full', anyOf: [Array(12).fill(country)] },
    { ...chat, id: 'protected', persistedRevision: '1' },
    { ...chat, id: 'template', actionIds: ['shared'] },
  ];
  const result = migrateDefinitions({ events, actions });
  const [question, ...retained] = result.definitions.events;
  expect(question).toMatchObject({
    id: 'question', trigger: EVENT_KIND.liveQuestion,
    anyOf: [[{ path: 'event.platform', operator: 'eq', value: provider }]],
  });
  expect(retained).toEqual(events.slice(1));
  expect(result.definitions.actions).toEqual(actions);
  expect(result.report.review).toHaveLength(4);
  expect(result.report.changed).toEqual(['question']);
  expect(() => migrateDefinitions({ events: [chat, chat], actions })).toThrow('duplicate');
});

test('migration saves an exact backup and restores it without replacing existing files', async () => {
  const root = await mkdtemp(join(tmpdir(), 'live-v1-'));
  try {
    const input = join(root, 'in.json');
    const output = join(root, 'out');
    const restored = join(root, 'restored.json');
    const original = JSON.stringify({ actions: [], events: [chat] }) + '\n';
    await writeFile(input, original);
    await migrateFile(input, output);
    await expect(migrateFile(input, output)).rejects.toThrow();
    const script = join(import.meta.dir, '../../../scripts/tools/migrate-live-v1.ts');
    const restore = () => Bun.spawnSync([process.execPath, script, output, '--restore', restored]);
    expect(restore().exitCode).toBe(0);
    expect(restore().exitCode).not.toBe(0);
    expect(await readFile(restored, 'utf8')).toBe(original);
    expect(await readFile(input, 'utf8')).toBe(original);
    const incomplete = join(root, 'incomplete.json');
    await writeFile(join(output, 'original.json'), original.slice(0, 12));
    await expect(restoreFile(output, incomplete)).rejects.toThrow('damaged');
    await rm(join(output, 'report.json'));
    await expect(restoreFile(output, incomplete)).rejects.toThrow();
    expect(await Bun.file(incomplete).exists()).toBe(false);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('a platform guard never replaces a positional capture from an alternative group', () => {
  const rule = { ...chat, matchMode: 'and', filters: [], anyOf: [[country]] };
  const { definitions } = migrateDefinitions({ events: [rule], actions: [] });
  const saved = normalizeEvent(definitions.events[0]);
  const input = { platform: provider, user: { country: 'PE' } };
  expect(recordOutcome(saved, input).captures['0']).toBe('PE');
  expect(recordOutcome(saved, { ...input, platform: 'other' }).matched).toBe(false);
});

test('fallback capture templates keep the original rule pending review', () => {
  const actions = [{ id: 'fallback', typeId: ACTION_TYPE.coreLog, config: { message: '{{ user.nickname || match.0 }}' } }];
  const events = [{ ...chat, actionIds: ['fallback'] }];
  const { definitions, report } = migrateDefinitions({ events, actions });
  expect(definitions.events).toEqual(events);
  expect(report.changed).toEqual([]);
  expect(report.review).toHaveLength(2);
});

test('whole capture objects and fallback expressions require owner review', () => {
  const actions = [{ id: 'all', typeId: ACTION_TYPE.coreLog, config: { message: "{{ match || 'none' }}" } }];
  const events = [{ ...chat, filters: [], actionIds: ['all'] }];
  const { definitions, report } = migrateDefinitions({ events, actions });
  expect(definitions.events).toEqual(events);
  expect(report.changed).toEqual([]);
  expect(report.review).toHaveLength(2);
});

test('v1 profile conversion preserves parameters and leaves unsafe flat rules for review', () => {
  const template = { templateVersion: 1, id: chat.id, actions: [], event: { trigger: chat.trigger } };
  const params = { count: 3 };
  const unsafe = [
    { matchMode: 'or', filters: chat.filters },
    { anyOf: [[country]] },
    { filters: Array(12).fill(country) },
  ].map(fields => ({ template: { ...template, event: { ...template.event, ...fields } } }));
  const profile = { profileVersion: 1, params, templates: [{ template, params }, ...unsafe] };
  const { definitions, report } = migrateDocument(profile);
  const filters = [{ path: 'event.platform', operator: 'eq', value: provider }];
  const converted = { ...template, event: { trigger: EVENT_KIND.liveChat, filters } };
  expect(definitions).toEqual({ ...profile, templates: [{ template: converted, params }, ...unsafe] });
  expect(report.changed).toEqual(['0/' + chat.id]);
  expect(report.review).toHaveLength(3);
  expect(migrateDocument(definitions).definitions).toEqual(definitions);
  expect(migrateDocument(template).definitions).toEqual(converted);
  expect(() => migrateDocument({ ...profile, signature: 'signed' })).toThrow('unsigned');
  expect(() => migrateDocument({ ...template, templateVersion: 2 })).toThrow('v1');
});

test('group-aware template import restricts each alternative without changing captures', () => {
  const full = Array(12).fill(country);
  const options = { templateGroups: true };
  const template = { templateVersion: 1, id: chat.id, actions: [] };
  const base = { trigger: chat.trigger, matchMode: chat.matchMode, filters: chat.filters };
  const cases = [
    { event: base, groups: [[guard]] },
    { event: { ...base, anyOf: [[country], [country]] }, groups: [[country, guard], [country, guard]] },
    { event: { ...base, anyOf: [[country, guard]] }, groups: [[country, guard]] },
    { event: { trigger: chat.trigger, filters: full }, groups: [[guard]] },
  ];
  for (const { event, groups } of cases) {
    const input = { ...template, event };
    const result = migrateDocument(input, options);
    const converted = { ...event, trigger: EVENT_KIND.liveChat, anyOf: groups };
    expect(result.definitions).toEqual({ ...template, event: converted });
    expect(migrateDocument(result.definitions, options).report.changed).toEqual([]);
    const saved = normalizeEvent({ ...chat, matchMode: 'and', ...converted });
    const data = { data: { comment: 'yes' }, user: { country: 'PE' } };
    expect(recordOutcome(saved, { ...data, platform: provider }).matched).toBe(true);
    expect(recordOutcome(saved, { ...data, platform: 'other' }).matched).toBe(false);
  }
  const blocked = [[full], [[]], [[guard], [country]], [[{ ...country, value: '{{event.type}}' }]]];
  for (const anyOf of blocked) {
    const input = { ...template, event: { ...base, anyOf } };
    const result = migrateDocument(input, options);
    expect(result.definitions).toEqual(input);
    expect(result.report.review).toHaveLength(1);
  }
});

test('profile migration reviews indirect provider references and honors entry overrides', () => {
  const event = { trigger: chat.trigger, filters: [{ ...country, value: '{{ params.kind }}' }] };
  const template = { templateVersion: 1, id: chat.id, actions: [], event };
  const dynamic = { ...event, filters: [{ ...country, path: '{{ params.field }}' }] };
  const templates = [
    { template },
    { template, params: { kind: 'event.type' } },
    { template, params: { kind: 'PE' } },
    { template: { ...template, event: dynamic }, params: { field: 'type' } },
  ];
  const profile = { profileVersion: 1, params: { kind: chat.trigger }, templates };
  const { report } = migrateDocument(profile);
  expect(report.changed).toEqual(['2/' + chat.id]);
  expect(report.review.map(row => row.id)).toEqual(['0/' + chat.id, '1/' + chat.id, '3/' + chat.id]);
  expect(() => migrateDocument({ ...profile, params: [] })).toThrow('parameter object');
});

test('profile parameters cannot hide match captures from action review', () => {
  const actions = [{ typeId: ACTION_TYPE.coreLog, config: { message: '{{ params.text }}' } }];
  const template = { templateVersion: 1, id: chat.id, actions, event: { trigger: chat.trigger } };
  const profile = { profileVersion: 1, params: { text: '{{ match }}' }, templates: [{ template }] };
  const result = migrateDocument(profile);
  expect(result.report.changed).toEqual([]);
  expect(result.report.review).toHaveLength(1);
  expect(result.definitions).toEqual(profile);
});

test('offline conversion keeps ambiguous reads and approval-bound actions in their original scope', () => {
  const messages = ['{{type}}', '{{ data.comment || type }}', '{{event}}', '{{event.data..name}}', '{{ data.x'];
  const actions = [
    ...messages.map((message, index) => ({ id: String(index), typeId: ACTION_TYPE.coreLog, config: { message } })),
    { id: 'bound', persistedRevision: '3', typeId: ACTION_TYPE.coreLog, config: { message: 'fixed' } },
    { id: 'safe', typeId: ACTION_TYPE.coreLog, config: { message: '{{ event.user.nickname }} says {{data.comment}}' } },
  ];
  const events = actions.map(({ id }) => ({ ...chat, id, actionIds: [id] }));
  const result = migrateDefinitions({ actions, events });
  expect(result.report.changed).toEqual(['safe']);
  expect(result.definitions.events.slice(0, -1)).toEqual(events.slice(0, -1));
  expect(result.definitions.actions).toEqual(actions);
  expect(migrateDefinitions(result.definitions).definitions).toEqual(result.definitions);
});

test('a profile cannot assemble a type read from parameters or hide it behind a fallback', () => {
  const event = { trigger: chat.trigger };
  const entry = (message: string) => {
    const actions = [{ typeId: ACTION_TYPE.coreLog, config: { message } }];
    return { template: { templateVersion: 1, id: chat.id, actions, event } };
  };
  const templates = [
    entry('{{type}}'),
    entry('{{event.data.id || type}}'),
    entry('{{\nparams.left }}{{\nparams.right }}'),
    entry('{{ user.nickname }}'),
  ];
  const params = { left: '{{ ty', right: 'pe }}' };
  const result = migrateDocument({ profileVersion: 1, templates, params });
  expect(result.report.changed).toEqual(['3/' + chat.id]);
  expect(result.report.review).toHaveLength(3);
});

test('offline migration scopes shared owner actions and retains unknown or dynamic configurations', () => {
  const uniqueId = '{{event.user.uniqueId}}';
  const safe = [
    { id: 'pause', typeId: ACTION_TYPE.coreDelay, config: { ms: '50' } },
    { id: 'reward', typeId: ACTION_TYPE.corePoints, config: { uniqueId, delta: 7 } },
    { id: 'charge', typeId: ACTION_TYPE.corePointsSubtract, config: { uniqueId, amount: '2' } },
  ];
  const review = [
    { id: 'script', typeId: ACTION_TYPE.coreCode, config: { source: "return event['type']" } },
    { id: 'plugin', typeId: ACTION_TYPE.deckScene, config: {} },
    { id: 'untyped', config: { message: 'literal' } },
    { id: 'dynamic', typeId: ACTION_TYPE.corePoints, config: { uniqueId, delta: '{{data.count}}' } },
    { id: 'invalid', typeId: ACTION_TYPE.coreDelay, config: { ms: '0x10' } },
    { id: 'extra', typeId: ACTION_TYPE.coreDelay, config: { ms: 5, extra: true } },
    { id: 'fallback', typeId: ACTION_TYPE.corePoints, config: { uniqueId: '{{user.id || type}}', delta: 5 } },
  ];
  const actions = [...safe, ...review];
  const events = [
    { ...chat, actionIds: safe.map(action => action.id) },
    ...review.map(({ id }) => ({ ...chat, id, actionIds: ['pause', id] })),
  ];
  const result = migrateDefinitions({ actions, events });
  expect(result.report.changed).toEqual([chat.id]);
  expect(result.definitions.events.slice(1)).toEqual(events.slice(1));
  expect(result.definitions.actions).toEqual(actions);
  expect(migrateDefinitions(result.definitions).definitions).toEqual(result.definitions);

  const template = { templateVersion: 1, id: chat.id, actions: safe, event: { trigger: chat.trigger } };
  const templates = [{ template }, ...review.map(action => ({ template: { ...template, actions: [action] } }))];
  const profile = migrateDocument({ profileVersion: 1, templates });
  expect(profile.report.changed).toEqual(['0/' + chat.id]);
  expect(profile.report.review).toHaveLength(review.length);
});
