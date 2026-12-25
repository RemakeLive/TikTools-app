import type { Composer } from 'vue-i18n';

export function ruleImportLabels(t: Composer['t'], count: number) {
  return {
    dropTitle: t('automations.import.dropTitle'),
    dropHint: t('automations.import.dropHint'),
    browse: t('automations.import.browse'),
    paste: t('automations.import.paste'),
    pasteBlocked: t('automations.import.pasteBlocked'),
    clipboard: t('automations.import.clipboard'),
    unreadable: t('automations.import.unreadable'),
    staged: t('automations.import.staged', { count }),
    clear: t('automations.import.clear'),
  };
}
