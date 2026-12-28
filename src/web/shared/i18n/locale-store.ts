import { diagnosticLog } from '@/shared/diagnostics/log.ts';
import { defineStore } from 'pinia';
import { computed, inject, type InjectionKey } from 'vue';
import { activateLocale, i18n, type Locale } from './i18n.ts';
import { storeLocale } from './locale-preference.ts';
import { useControlClient } from '@/shared/api/use-control-client.ts';

export const syncLocaleWithHostKey: InjectionKey<boolean> = Symbol('sync-locale-with-host');

export const useLocaleStore = defineStore('locale', () => {
  const locale = computed<Locale>(() => i18n.global.locale.value);
  const client = useControlClient();
  const syncWithHost = inject(syncLocaleWithHostKey, true);

  async function setLocale(next: Locale): Promise<void> {
    if (next === locale.value) return;
    storeLocale(next);
    await activateLocale(next);
    if (!syncWithHost) return;
    // Best-effort v2 staging: never blocks local locale switching.
    void client.call('sync.v2.stagePreferences', { locale: next }).catch(() => {
      diagnosticLog.record({ source: 'sync', level: 'warning', code: 'locale.stage', message: 'Could not queue the locale for sync.' });
    });
  }

  return { locale, setLocale };
});
