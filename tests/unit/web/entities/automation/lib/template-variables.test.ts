import { afterEach, describe, expect, it } from 'vitest';
import { registerAutocompleteContribution, resetAutocompleteRegistry, setAutocompletePluginState } from "../../../../../../src/automation/autocomplete-registry.ts";
import { templateVariables, variableScopeFor } from '../../../../../../src/web/entities/automation/lib/template-variables.ts';
import { activateLocale } from '@/shared/i18n/i18n.ts';
import { testMessage } from '@/shared/i18n/test-message.ts';
import { EVENT_KIND } from '../../../../../shared/index.ts';

afterEach(async () => { await activateLocale('en'); });

describe('template variables', () => {
  it('derives a scope from the field name', () => {
    expect(variableScopeFor('webhookUrl')).toBe('all');
    expect(variableScopeFor('uniqueId')).toBe('identity');
    expect(variableScopeFor('soundFile')).toBe('file');
    expect(variableScopeFor('message')).toBe('text');
    expect(variableScopeFor('payload')).toBe('all');
  });

  it('offers registry paths, filtered by scope, plus globals', () => {
    const all = templateVariables({ trigger: EVENT_KIND.tiktokGift, scope: 'all', locale: 'en', globals: { score: '1' } });
    expect(all.some((variable) => variable.value === 'event.data.giftName')).toBe(true);
    expect(all.at(-1)).toEqual({ value: 'globals.score', label: 'score', detail: 'globals.score' });
    const identity = templateVariables({ trigger: EVENT_KIND.tiktokGift, scope: 'identity', locale: 'es' });
    expect(identity.length).toBeGreaterThan(0);
    expect(identity.every((variable) => /(uniqueId|userId|nickname|username|roomId|creator|user)$/i.test(variable.value))).toBe(true);
  });

  it('never repeats a path', () => {
    const values = templateVariables({ scope: 'all', locale: 'en' }).map((variable) => variable.value);
    expect(new Set(values).size).toBe(values.length);
  });

  it('offers event captures even for a text field, after globals', () => {
    const values = templateVariables({
      scope: 'text', locale: 'en', globals: { score: '1' }, captures: ['match.prefix', 'match.1'],
    });
    expect(values.at(-2)).toEqual({
      value: 'match.prefix',
      label: testMessage('en', 'schemaForm.captureVariable'),
      detail: testMessage('en', 'schemaForm.captureVariableHint'),
    });
    expect(values.at(-1)?.value).toBe('match.1');
  });

  for (const locale of ['zh', 'ja'] as const) it(`localizes ${locale} field labels while preserving machine paths and globals`, async () => {
    await activateLocale(locale);
    const values = templateVariables({ trigger: EVENT_KIND.tiktokGift, scope: 'all', locale, globals: { score: '1' } });
    const nickname = values.find((item) => item.value === 'event.user.nickname');
    expect(nickname?.label).toBe(testMessage(locale, 'automation.event.field.event.user.nickname.label'));
    expect(nickname?.detail).toBe('event.user.nickname');
    expect(values.at(-1)).toEqual({ value: 'globals.score', label: 'score', detail: 'globals.score' });
  });
});

describe('schema completion metadata', () => {
  afterEach(resetAutocompleteRegistry);
  const options = { scope: 'all', locale: 'en', triggers: [EVENT_KIND.tiktokGift] } as const;

  it('keeps late global and capture matches and never copies secret values', () => {
    const globals = Object.fromEntries(Array.from({ length: 75 }, (_, i) => ['key' + i, 'private']));
    globals.token = 'hidden-value';
    const result = templateVariables({ ...options, globals, globalTypes: { token: 'secret' }, captures: ['match.1'] });
    expect(result.findIndex(item => item.value === 'globals.token')).toBeGreaterThan(60);
    expect(result.at(-2)).toEqual({ value: 'globals.token', label: 'token', detail: 'globals.token', type: 'secret', sensitive: true });
    expect(result.at(-1)?.value).toBe('match.1');
    expect(JSON.stringify(result)).not.toMatch(/hidden-value|private/);
  });

  it('limits contributions to active plugins and linked triggers', () => {
    const path = 'event.data.customMetric';
    registerAutocompleteContribution({
      id: 'demo/metrics', pluginId: 'demo', triggers: [EVENT_KIND.tiktokGift],
      fields: [{ path, kind: 'number', label: { default: 'Metric', i18key: '' } }],
    });
    setAutocompletePluginState('demo', { installed: true, enabled: true });
    expect(templateVariables(options).some(item => item.value === path)).toBe(true);
    expect(templateVariables({ ...options, triggers: [EVENT_KIND.tiktokChat] }).some(item => item.value === path)).toBe(false);
    setAutocompletePluginState('demo', { installed: true, enabled: false });
    expect(templateVariables(options).some(item => item.value === path)).toBe(false);
  });

  it('previews zero for a single built-in counter without disclosing other data', () => {
    const liveData = { repeatCount: 0, giftName: 'private gift' };
    const counter = (item: { value: string }) => item.value === 'event.data.repeatCount';
    const result = templateVariables({ ...options, liveData });
    expect(result.find(counter)).toMatchObject({ sample: 0, sampleAllowed: true });
    expect(JSON.stringify(result)).not.toContain('private gift');
    expect(templateVariables({ ...options, triggers: [...options.triggers, EVENT_KIND.tiktokChat], liveData }).find(counter)?.sample).toBeUndefined();
  });
});
