import { expect, test } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  applyRuleTemplate,
  snapshotRuleTemplates,
  exportRuleTemplate,
  missingRuleTemplateRequirements,
  parseRuleTemplate,
  parseRuleTemplateList,
  ruleParamDefaults,
  substituteRuleParams,
} from '@/entities/rule-template/lib/rule-templates.ts';
import { supportedLocales } from '@/shared/i18n/supported-locales.ts';
import { ACTION_TYPE, EVENT_KIND } from '@tests/shared/index.ts';
import { isRecord, propertyOf } from '@tests/unit/support/json.ts';

const builtinDocuments: unknown[] = JSON.parse(
  readFileSync(join(process.cwd(), 'crates', 'tiktools-core', 'src', 'services', 'builtin-templates.json'), 'utf8'),
);
const MINIMAL = {
  templateVersion: 1,
  id: 'gift-log',
  title: 'Gift log',
  actions: [{ name: 'Log', typeId: ACTION_TYPE.coreLog, config: { message: 'hi' } }],
  event: { name: 'Gift', trigger: EVENT_KIND.tiktokGift },
};

test('host templates parse, stay available on installed types, and round-trip', () => {
  // The host serves these documents in the snapshot from
  // crates/tiktools-core/src/services/builtin-templates.json; the frontend
  // never hardcodes its own copy anymore.
  const templates = snapshotRuleTemplates({ hostTemplates: builtinDocuments });
  expect(templates.length).toBeGreaterThanOrEqual(4);
  const available = new Set([ACTION_TYPE.coreFetch, ACTION_TYPE.corePoints, ACTION_TYPE.corePointsSubtract, 'audio.play', ACTION_TYPE.coreLog]);
  for (const template of templates) {
    const requirements = missingRuleTemplateRequirements(
      template,
      available,
      [EVENT_KIND.liveGift, EVENT_KIND.liveChat],
    );
    expect(requirements).toEqual({ missingTypeIds: [], unknownTrigger: false });
    const reparsed = parseRuleTemplate(JSON.parse(exportRuleTemplate(template)));
    expect(reparsed.ok).toBe(true);
    if (!reparsed.ok) throw new Error('Invalid builtin template');
    expect(reparsed.template.event.filters.at(-1)).toMatchObject({
      path: 'event.platform', operator: 'eq', value: 'org.remakelive.tiktok',
    });
    expect(reparsed.template.event.matchMode).not.toBe('or');
  }
});

test('snapshot templates dedupe by id and drop unparseable entries', () => {
  const minimal = (id: string) => ({
    templateVersion: 1,
    id,
    title: { default: id },
    actions: [{ name: 'Log', typeId: ACTION_TYPE.coreLog, config: {} }],
    event: { name: id, trigger: EVENT_KIND.tiktokChat },
  });
  const templates = snapshotRuleTemplates({
    hostTemplates: [minimal('host-one')],
    pluginTemplates: [minimal('host-one'), minimal('sonicboom.server/chat-tts'), { broken: true }],
  });
  expect(templates.map((template) => template.id)).toEqual(['host-one', 'sonicboom.server/chat-tts']);
});

test('minimal template normalizes defaults', () => {
  const parsed = parseRuleTemplate(MINIMAL);
  expect(parsed.ok).toBe(true);
  if (!parsed.ok) return;
  expect(parsed.template).toMatchObject({
    id: 'gift-log',
    icon: 'plugin',
    actions: [{ name: 'Log', typeId: ACTION_TYPE.coreLog, enabled: true, config: { message: 'hi' } }],
    event: {
      name: 'Gift',
      enabled: true,
      trigger: EVENT_KIND.tiktokGift,
      filters: [],
      cooldownMs: 0,
      cooldownScope: 'global',
      runMode: 'all',
    },
  });
});

test('malformed templates yield display-safe errors, never throw', () => {
  expect(parseRuleTemplate(null)).toEqual({ ok: false, errors: ['template must be a JSON object'] });
  expect(parseRuleTemplate({ ...MINIMAL, templateVersion: 99 }).ok).toBe(false);
  expect(parseRuleTemplate({ ...MINIMAL, id: '../evil' }).ok).toBe(false);
  expect(parseRuleTemplate({ ...MINIMAL, actions: [] }).ok).toBe(false);
  expect(parseRuleTemplate({ ...MINIMAL, event: { name: 'x' } }).ok).toBe(false);
  const badFilter = parseRuleTemplate({
    ...MINIMAL,
    event: { name: 'x', trigger: EVENT_KIND.tiktokGift, filters: [{ path: 'p', operator: 'nope', value: '' }] },
  });
  expect(badFilter.ok).toBe(false);
});

test('list import accepts a single doc, an array, or {templates}', () => {
  expect(parseRuleTemplateList(MINIMAL).templates).toHaveLength(1);
  expect(parseRuleTemplateList([MINIMAL, { ...MINIMAL, id: 'second' }]).templates).toHaveLength(2);
  expect(parseRuleTemplateList({ templates: [MINIMAL] }).templates).toHaveLength(1);
  const mixed = parseRuleTemplateList([MINIMAL, { templateVersion: 1 }]);
  expect(mixed.templates).toHaveLength(1);
  expect(mixed.errors.length).toBeGreaterThan(0);
});

test('params substitute raw for sole spans and text otherwise, event spans survive', () => {
  expect(substituteRuleParams('{{ params.delta }}', { delta: 10 })).toBe(10);
  expect(substituteRuleParams('n={{ params.delta }}!', { delta: 10 })).toBe('n=10!');
  expect(substituteRuleParams('{{ event.user.uniqueId }}', {})).toBe('{{ event.user.uniqueId }}');
  expect(substituteRuleParams('{{ params.missing }}', {})).toBe('');
  expect(ruleParamDefaults({ type: 'object', properties: { url: { default: 'https://' } } })).toEqual({ url: 'https://' });
});

test('apply assigns fresh ids, links the event, and keeps runtime spans', () => {
  const parsed = parseRuleTemplate({
    ...MINIMAL,
    actions: [{ name: 'P {{ params.delta }}', typeId: ACTION_TYPE.corePoints, config: { delta: '{{ params.delta }}', note: '{{ event.type }}' } }],
  });
  expect(parsed.ok).toBe(true);
  if (!parsed.ok) return;
  const first = applyRuleTemplate(parsed.template, { delta: 5 });
  const second = applyRuleTemplate(parsed.template, { delta: 5 }, { eventName: 'Custom' });
  expect(first.actions[0]?.config).toEqual({ delta: 5, note: '{{ event.type }}' });
  expect(first.event.actionIds).toEqual(first.actions.map((action) => action.id));
  expect(first.event.id).not.toBe(second.event.id);
  expect(first.actions[0]?.id).not.toBe(second.actions[0]?.id);
  expect(second.event.name).toBe('Custom');
  expect(first.actions[0]?.name).toBe('P 5');
});

test('shared fixtures agree with the Rust engine (valid vs invalid)', () => {
  const root = join(process.cwd(), 'tests', 'fixtures', 'migrations', 'v1', 'templates');
  const valid = parseRuleTemplate(JSON.parse(readFileSync(join(root, 'valid-minimal.json'), 'utf8')));
  expect(valid.ok).toBe(true);
  expect(parseRuleTemplate(JSON.parse(readFileSync(join(root, 'invalid-version.json'), 'utf8'))).ok).toBe(false);
  expect(parseRuleTemplate(JSON.parse(readFileSync(join(root, 'invalid-operator.json'), 'utf8'))).ok).toBe(false);
});

test('missing requirements name unavailable types and unknown triggers', () => {
  const parsed = parseRuleTemplate(MINIMAL);
  expect(parsed.ok).toBe(true);
  if (!parsed.ok) return;
  expect(missingRuleTemplateRequirements(parsed.template, new Set(), [EVENT_KIND.tiktokChat])).toEqual({
    missingTypeIds: [ACTION_TYPE.coreLog],
    unknownTrigger: true,
  });
});

function templateMessageKeys(node: unknown): string[] {
  if (Array.isArray(node)) return node.flatMap(templateMessageKeys);
  if (!isRecord(node)) return [];
  const keys = Object.values(node).flatMap(templateMessageKeys);
  if (typeof node['i18key'] === 'string') keys.push(node['i18key']);
  return keys;
}

test.each(supportedLocales)('builtin template keys match the %s catalog without fallbacks or orphans', async (locale) => {
  const keys = new Set(templateMessageKeys(builtinDocuments));
  const messages: unknown = (await import(`@/shared/i18n/locales/${locale}.ts`)).default;
  for (const key of keys) {
    const label = key.split('.').reduce(propertyOf, messages);
    expect(label, `${locale} missing ${key}`).toEqual(expect.stringMatching(/\S/));
  }

  const catalog = propertyOf(propertyOf(messages, 'automations'), 'builtinTemplates');
  if (!isRecord(catalog)) throw new Error(`${locale} has no builtin template catalog`);
  const prefix = 'automations.builtinTemplates.';
  const expected = [...keys].filter((key) => key.startsWith(prefix)).sort();
  expect(Object.keys(catalog).map((key) => prefix + key).sort()).toEqual(expected);
});
