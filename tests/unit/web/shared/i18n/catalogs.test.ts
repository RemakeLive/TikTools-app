import { afterEach, describe, expect, it, vi } from 'vitest';
import { activateLocale, i18n, supportedLocales, type Locale } from '@/shared/i18n/i18n.ts';
import { V1_EVENT_INPUT_TYPES } from '@automation/contracts/events.ts';
import { triggerMessageKey } from '@/entities/automation/lib/automation-records.ts';
import english from '@/shared/i18n/locales/en.ts';
import { defined } from '@tests/shared/index.ts';

type Tree = { [key: string]: string | Tree };

const catalogs: Record<Locale, () => Promise<{ default: Tree }>> = {
  en: () => import('@/shared/i18n/locales/en.ts'),
  es: () => import('@/shared/i18n/locales/es.ts'),
  pt: () => import('@/shared/i18n/locales/pt.ts'),
  fr: () => import('@/shared/i18n/locales/fr.ts'),
  zh: () => import('@/shared/i18n/locales/zh.ts'),
  ja: () => import('@/shared/i18n/locales/ja.ts'),
};

function flatten(tree: Tree, prefix = ''): Map<string, string> {
  const leaves = new Map<string, string>();
  for (const [key, value] of Object.entries(tree)) {
    const path = `${prefix}${key}`;
    if (typeof value === 'string') leaves.set(path, value);
    else for (const [leafKey, leafValue] of flatten(value, `${path}.`)) leaves.set(leafKey, leafValue);
  }
  return leaves;
}

const reference = flatten(english);
const placeholders = (message: string): string[] => [...message.matchAll(/\{(\w+)\}/g)].map((match) => defined(match[1])).sort();
const compilerSyntax = /[{}@|]/;

afterEach(async () => {
  await activateLocale('en');
});

describe('message catalogs', () => {
  // One pass per locale: keys/placeholders/plurals, trigger labels and
  // compiler syntax all check the same flattened catalog.
  it.each(supportedLocales)('%s ships the English keys, labels triggers and compiles', async (locale) => {
    const catalog = flatten((await catalogs[locale]()).default);
    expect(catalog.get('packages.categories.overlays')?.trim()).toBeTruthy();
    expect([...catalog.keys()].sort(), `${locale} catalog keys`).toEqual([...reference.keys()].sort());
    for (const [key, source] of reference) {
      const translated = defined(catalog.get(key));
      expect(placeholders(translated), `${locale}: ${key}`).toEqual(placeholders(source));
      expect(translated.split('|').length, `${locale} plural forms: ${key}`).toBe(source.split('|').length);
    }
    for (const trigger of V1_EVENT_INPUT_TYPES) {
      const key = triggerMessageKey(trigger);
      expect(catalog.get(key), `${locale}: ${key}`).toBeTruthy();
    }
    const keys = [...reference.keys()].filter((key) => compilerSyntax.test(defined(catalog.get(key))));
    const errors: string[] = [];
    let current = '';
    // Vue-i18n can report a compiler error and return the raw message instead of
    // throwing. Catch that failure as well, especially unescaped @ and braces.
    const logger = vi.spyOn(console, 'error').mockImplementation((...args: unknown[]) => errors.push(`${current}: ${args.map(String).join(' ')}`));
    try {
      await activateLocale(locale);
      for (const key of keys) {
        current = `${locale}:${key}`;
        expect(() => i18n.global.t(key, { count: 1, ms: 1, attempt: 1, max: 5 })).not.toThrow();
      }
      expect(errors).toEqual([]);
    } finally { logger.mockRestore(); }
  });
});
