import { afterEach, describe, expect, it } from 'vitest';
import { computed } from 'vue';
import { activateLocale, i18n, isLocale, localizedText, mergePluginMessages, nestMessages, supportedLocales } from '@/shared/i18n/i18n.ts';

afterEach(async () => {
  mergePluginMessages({});
  await activateLocale('en');
});

describe('activateLocale', () => {
  it('lazy-loads a locale and switches to it', async () => {
    await activateLocale('es');
    expect(i18n.global.locale.value).toBe('es');
    expect(i18n.global.te('common.cancel')).toBe(true);
    expect(i18n.global.t('common.cancel')).not.toBe('Cancel');
    expect(document.documentElement.lang).toBe('es');
  });

  it('falls back to english for the base locale', async () => {
    await activateLocale('en');
    expect(i18n.global.te('common.cancel')).toBe(true);
    expect(document.documentElement.lang).toBe('en');
  });

  it('loads the complete Chinese and Japanese catalogs with canonical document languages', async () => {
    await activateLocale('zh');
    expect(i18n.global.te('common.cancel')).toBe(true);
    expect(document.documentElement.lang).toBe('zh');
    await activateLocale('ja');
    expect(i18n.global.te('common.cancel')).toBe(true);
    expect(document.documentElement.lang).toBe('ja');
  });
});

describe('isLocale', () => {
  it('accepts supported locales only', () => {
    expect(supportedLocales.every(isLocale)).toBe(true);
    expect(isLocale('de')).toBe(false);
    expect(isLocale(undefined)).toBe(false);
  });
});

describe('nestMessages', () => {
  it('turns dotted keys into a message tree', () => {
    expect(nestMessages({ 'plugin.title': 'Title', 'plugin.actions.run': 'Run', root: 'Root' })).toEqual({
      plugin: { title: 'Title', actions: { run: 'Run' } },
      root: 'Root',
    });
  });

  it('keeps the first value when a key collides with a branch', () => {
    expect(nestMessages({ plugin: 'Plugin', 'plugin.title': 'Title' })).toEqual({ plugin: 'Plugin' });
    expect(nestMessages({ 'plugin.title': 'Title', plugin: 'Plugin' })).toEqual({ plugin: { title: 'Title' } });
  });
});

describe('mergePluginMessages', () => {
  it('withdraws a disabled trigger across locales and restores the current label on reinstall', async () => {
    const key = 'sample.alert.title';
    const other = 'sample.audio.title';
    const label = computed(() => localizedText({ i18key: key, default: 'Unavailable' }));
    mergePluginMessages({
      en: { [key]: 'Alert', [other]: 'Audio' },
      fr: { [key]: 'Alerte' },
    });
    expect(label.value).toBe('Alert');
    await activateLocale('fr');
    expect(label.value).toBe('Alerte');

    mergePluginMessages({ en: { [other]: 'Audio' } });
    expect(label.value).toBe('Unavailable');
    expect(i18n.global.te(key, 'fr')).toBe(false);
    expect(i18n.global.te('automation.event.field.event.data.action.label')).toBe(true);
    await activateLocale('en');
    expect(i18n.global.te(key)).toBe(false);
    expect(i18n.global.t(other)).toBe('Audio');

    mergePluginMessages({ en: { [key]: 'New alert' } });
    expect(label.value).toBe('New alert');
    expect(i18n.global.te(other)).toBe(false);
  });

  it('keeps app and host labels when a plugin adds and removes sibling messages', async () => {
    await activateLocale('es');
    const app = 'common.cancel';
    const host = 'automation.event.field.event.data.action.label';
    const sibling = 'automation.event.field.event.data.action.extra';
    const originals = [i18n.global.t(app), i18n.global.t(host)];
    mergePluginMessages({ es: { [app]: 'Override', [host]: 'Override', [sibling]: 'Extra' } });
    expect([i18n.global.t(app), i18n.global.t(host)]).toEqual(originals);
    expect(i18n.global.t(sibling)).toBe('Extra');
    mergePluginMessages({});
    expect([i18n.global.t(app), i18n.global.t(host)]).toEqual(originals);
    expect(i18n.global.te(sibling)).toBe(false);
  });

  it('leaves the locale tree in place when a snapshot has the same labels', () => {
    const messages = { 'sample.audio.title': 'Audio', 'sample.alert.title': 'Alert' };
    mergePluginMessages({ en: messages });
    const initial = i18n.global.getLocaleMessage('en');
    mergePluginMessages({ en: { ...messages } });
    expect(i18n.global.getLocaleMessage('en')).toBe(initial);
  });

  it('merges plugin catalogs into supported locales with interpolation', () => {
    mergePluginMessages({ en: { 'sample.greeting': 'Hello {name}' }, xx: { 'sample.greeting': 'ignored' } });
    expect(i18n.global.t('sample.greeting', { name: 'Ana' })).toBe('Hello Ana');
    expect(i18n.global.availableLocales).not.toContain('xx');
  });

  it('uses the raw localized catalog string when placeholder documentation is not compilable interpolation', () => {
    mergePluginMessages({ en: { 'sample.template': 'Use {{ event.data.comment }} verbatim' } });
    expect(localizedText({ default: 'English fallback', i18key: 'sample.template' })).toBe('Use {{ event.data.comment }} verbatim');
  });
});
