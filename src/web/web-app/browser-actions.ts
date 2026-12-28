import type { ActionTypeDefinition, LiveAction, Localized, TranslationCatalog } from '@automation/behavior/types.ts';
import builtinTranslations from '@repo/crates/tiktools-core/src/services/builtin-translations.json';
import { normalizeLocale, supportedLocales } from '@/shared/i18n/supported-locales.ts';
import { manifests } from '@tiktools/browser-inference/models';
import { actionCopy } from './action-copy.ts';
import { bonusId, moderationId, speechId, validSpeechText } from './browser-action-ids.ts';

const amounts = ['1', '5', '10', '25', '50', '100'];
const decisions = ['hide', 'mute'] as const;

export function actionLabel(key: keyof typeof actionCopy.en): Localized {
  return { default: actionCopy.en[key], i18key: 'automation.browser.' + key };
}

export function actionMessages(locale: string) {
  return actionCopy[normalizeLocale(locale) ?? 'en'];
}

export function actionTranslations(extra?: TranslationCatalog): TranslationCatalog {
  const catalog: TranslationCatalog = {};
  for (const locale of supportedLocales) {
    const copy = actionCopy[locale];
    catalog[locale] = {
      ...extra?.[locale],
      ...builtinTranslations[locale],
      'automation.action.core.log.field.message.label': copy.message,
      ...Object.fromEntries(Object.entries(copy).map(([key, text]) => ['automation.browser.' + key, text])),
    };
  }
  return catalog;
}

const base = { version: 1, requiredCapabilities: [] };
const plugin = (id: string) => ({ ...base, source: { kind: 'plugin' as const, pluginId: id } });

export const browserActions: ActionTypeDefinition[] = [
  {
    ...plugin(manifests.speech.id), id: speechId, tag: 'tts', title: actionLabel('speak'), description: actionLabel('speechHelp'),
    fields: [{
      key: 'text', kind: 'textarea', label: actionLabel('text'), template: true,
      value: '{{ event.user.nickname }}: {{ event.data.comment }}',
    }],
  },
  {
    ...plugin(manifests.moderation.id), id: moderationId, tag: 'moderation', title: actionLabel('moderate'), description: actionLabel('moderationHelp'),
    fields: [{
      key: 'mode', kind: 'select', label: actionLabel('mode'), value: 'hide', hint: actionLabel('requiresFilter'),
      options: decisions.map(value => ({ value, label: actionLabel(value) })),
    }],
  },
  {
    ...base, source: { kind: 'builtin' }, id: bonusId, tag: 'points', title: actionLabel('bonus'), description: actionLabel('bonusHelp'),
    fields: [{
      key: 'amount', kind: 'select', label: actionLabel('amount'), value: '10',
      options: amounts.map(value => ({ value, label: { default: value, i18key: '' } })),
    }],
  },
];

export function supportedBrowserAction({ typeId, config }: LiveAction): boolean {
  if (Object.keys(config).length !== 1) return false;
  switch (typeId) {
    case speechId: return validSpeechText(config.text);
    case bonusId: return amounts.some(amount => amount === config.amount);
    case moderationId: return decisions.some(mode => mode === config.mode);
    default: return false;
  }
}
