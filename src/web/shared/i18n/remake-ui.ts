import { uiLocaleKey, type UiLocale } from '@remakelive/ui/advanced';
import type { App } from 'vue';
import { i18n, localizedText } from './i18n.ts';

const locale: UiLocale = {
  locale: i18n.global.locale,
  t: (key, params) => i18n.global.t(key, params ?? {}),
  n: value => i18n.global.n(value),
  localizedText,
};

export function installRemakeLocale(app: App): void {
  app.provide(uiLocaleKey, locale);
}
