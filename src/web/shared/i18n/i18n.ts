import { createI18n } from 'vue-i18n';
import type { TranslationCatalog } from '../../../shared/localized.ts';
import en from './locales/en.ts';
import { supportedLocales, type Locale } from './supported-locales.ts';
export { supportedLocales, isLocale, normalizeLocale, type Locale } from './supported-locales.ts';

export type MessageSchema = typeof en;


const fallbackLocale = 'en' satisfies Locale;

const loaders: Record<Exclude<Locale, typeof fallbackLocale>, () => Promise<{ default: MessageSchema }>> = {
  es: () => import('./locales/es.ts'),
  pt: () => import('./locales/pt.ts'),
  fr: () => import('./locales/fr.ts'),
  zh: () => import('./locales/zh.ts'),
  ja: () => import('./locales/ja.ts'),
};

// Only display strings for host-owned keys. Native descriptors, capabilities,
// field paths and executable behavior continue to come from the host.
const hostLoaders: Partial<Record<Locale, () => Promise<{ default: Record<string, string> }>>> = {
  es: () => import('./host-messages/es.ts'),
  pt: () => import('./host-messages/pt.ts'),
  fr: () => import('./host-messages/fr.ts'),
  zh: () => import('./host-messages/zh.ts'),
  ja: () => import('./host-messages/ja.ts'),
};

declare module 'vue-i18n' {
  export interface DefineLocaleMessage extends MessageSchema {}
}

export const i18n = createI18n<[MessageSchema], Locale, false>({
  legacy: false,
  locale: fallbackLocale,
  fallbackLocale,
  messages: { en } as Record<Locale, MessageSchema>,
});

type MessageTree = { [key: string]: string | MessageTree };
const baseMessages = new Map<Locale, MessageTree>([[fallbackLocale, en]]);
const pluginMessages = new Map<Locale, Record<string, string>>();

// Keep imported catalogs immutable. Only copy branches shared by both
// sources, and never let a contribution replace an app or host message.
function withMessages(base: MessageTree, extra: MessageTree): MessageTree {
  const messages = { ...base };
  for (const [key, value] of Object.entries(extra)) {
    const existing = base[key];
    if (existing === undefined) messages[key] = value;
    else if (typeof existing === 'object' && typeof value === 'object') messages[key] = withMessages(existing, value);
  }
  return messages;
}

function refreshMessages(locale: Locale): void {
  const base = baseMessages.get(locale) ?? {};
  const extra = pluginMessages.get(locale);
  i18n.global.setLocaleMessage<MessageTree>(locale, extra ? withMessages(base, nestMessages(extra)) : base);
}

export async function activateLocale(locale: Locale): Promise<void> {
  if (locale !== fallbackLocale && !baseMessages.has(locale)) {
    const [messages, host] = await Promise.all([loaders[locale](), hostLoaders[locale]?.()]);
    baseMessages.set(locale, host ? withMessages(messages.default, nestMessages(host.default)) : messages.default);
    refreshMessages(locale);
  }
  i18n.global.locale.value = locale;
  document.documentElement.lang = locale;
}

export function nestMessages(flat: Record<string, string>): MessageTree {
  const tree: MessageTree = {};
  for (const [key, value] of Object.entries(flat)) {
    const path = key.split('.');
    const leaf = path.pop();
    if (leaf === undefined || path.some(part => Object.hasOwn(Object.prototype, part))) continue;
    let node = tree;
    let blocked = false;
    for (const segment of path) {
      const next = node[segment];
      if (typeof next === 'string') {
        blocked = true;
        break;
      }
      node = next ?? (node[segment] = {});
    }
    if (!blocked && typeof node[leaf] !== 'object') node[leaf] = value;
  }
  return tree;
}

/** Each behavior snapshot supplies the complete set of active contributions. */
export function mergePluginMessages(catalog: TranslationCatalog): void {
  for (const locale of supportedLocales) {
    const messages = catalog[locale];
    if (messages) {
      // Saving a rule also refreshes the snapshot. Avoid invalidating every
      // translated component when only the rule changed.
      const previous = pluginMessages.get(locale);
      const keys = Object.keys(messages);
      if (previous && keys.length === Object.keys(previous).length && keys.every(key => previous[key] === messages[key])) continue;
      pluginMessages.set(locale, { ...messages });
    } else if (!pluginMessages.delete(locale)) continue;
    refreshMessages(locale);
  }
}

function rawMessage(key: string, locale: string): string | undefined {
  let value: unknown = i18n.global.getLocaleMessage(locale);
  for (const part of key.split('.')) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
    value = (value as Record<string, unknown>)[part];
  }
  return typeof value === 'string' ? value : undefined;
}

export function localizedText(value: unknown): string {
  if (typeof value === 'string') return value;
  if (!value || typeof value !== 'object' || Array.isArray(value)) return '';
  const { i18key, default: fallback } = value as { i18key?: unknown; default?: unknown };
  if (typeof i18key === 'string' && i18key && (i18n.global.te(i18key) || i18n.global.te(i18key, fallbackLocale))) {
    try {
      return i18n.global.t(i18key);
    } catch {
      // Plugin copy often documents automation placeholders such as
      // `{{ event.data.comment }}`. Those braces are data, not vue-i18n
      // interpolation; if the message compiler rejects them, prefer the raw
      // catalog string in the active locale over the English descriptor fallback.
      const raw = rawMessage(i18key, i18n.global.locale.value) ?? rawMessage(i18key, fallbackLocale);
      if (raw) return raw;
      return typeof fallback === 'string' ? fallback : i18key;
    }
  }
  return typeof fallback === 'string' ? fallback : '';
}
