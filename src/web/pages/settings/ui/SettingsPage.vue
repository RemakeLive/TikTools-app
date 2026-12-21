<script setup lang="ts">
import { useTemplateRef, computed, markRaw, ref, type Component } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter } from 'vue-router';
import { guideAction } from '@/features/guided-help/model/guide-vocabulary.ts';
import { useGuideActions } from '@/features/guided-help/model/use-guide-actions.ts';
import { useLocaleStore } from '@/shared/i18n/locale-store.ts';
import CloudAccountEditor from '@/features/cloud-account/ui/CloudAccountEditor.vue';
import AppUpdater from '@/features/app-updater/ui/AppUpdater.vue';
import LanguageSelect from '@/features/change-language/ui/LanguageSelect.vue';
import type { Locale } from '@/shared/i18n/i18n.ts';
import { currentAppTheme, setAppThemePreference, type AppTheme } from '@/shared/lib/app-theme.ts';
import SettingsRow from '@/shared/ui/settings-row/SettingsRow.vue';
import BaseComboBox from '@/shared/ui/combo-box/BaseComboBox.vue';
import BaseGroupBox from '@/shared/ui/group-box/BaseGroupBox.vue';
import IconGear from '@/shared/ui/icon/icons/IconGear.vue';
import IconGlobe from '@/shared/ui/icon/icons/IconGlobe.vue';
import ReviewModeSetting from '@/features/review-shared/ui/ReviewModeSetting.vue';
import BaseTabs from '@/shared/ui/tabs/BaseTabs.vue';

/**
 * Settings keeps what belongs to the application itself. Plugin preferences, overlays, webhooks,
 * variables and cloud documents live in the area they configure.
 */
type SettingsSection = 'general' | 'account';

const sections: ReadonlyArray<{ id: SettingsSection; icon: Component }> = [
  { id: 'general', icon: markRaw(IconGear) },
  { id: 'account', icon: markRaw(IconGlobe) },
];

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const localeStore = useLocaleStore();

const tabs = computed(() => sections.map((entry) => ({ value: entry.id, label: t(`settingsLayout.labels.${entry.id}`), icon: entry.icon })));

// An unknown (or moved) section lands on General; the router redirects the links of moved areas.
const section = computed<SettingsSection>({
  get: () => sections.find((entry) => entry.id === String(route.query.section ?? ''))?.id ?? 'general',
  set: (value) => void router.replace({ query: { ...route.query, section: value } }),
});

const guideOwner = useTemplateRef<HTMLElement>('guideOwner');
useGuideActions('settings', {
  [guideAction.settings.selectGeneral]: async () => {
    if (section.value === 'general') return false;
    await router.replace({ query: { ...route.query, section: 'general' } });
    return true;
  },
}, guideOwner);

const locale = computed<Locale>({
  get: () => localeStore.locale,
  set: (value) => void localeStore.setLocale(value),
});

// The docs demo follows its host or the OS instead of the app preference.
const canChangeTheme = !document.documentElement.hasAttribute('data-demo');
const theme = ref(currentAppTheme());
const themeOptions = computed(() => [
  { value: 'light', label: t('settingsLayout.appearance.light') },
  { value: 'dark', label: t('settingsLayout.appearance.dark') },
] as const);

function changeTheme(value: AppTheme | undefined): void {
  if (!value) return;
  theme.value = value;
  setAppThemePreference(value);
}
</script>

<template>
  <div class="settings-page" ref="guideOwner" data-guide-scope="settings">
    <BaseTabs
      v-model="section"
      data-guide="settings-sections"
      class="settings-page__tabs"
      :tabs="tabs"
    >
      <section
        class="settings-page__content"
        :class="{ 'settings-page__content--wide': section === 'account' }"
        :aria-label="t(`settingsLayout.labels.${section}`)"
      >
        <template v-if="section === 'general'">
          <BaseGroupBox data-guide="settings-language" :title="t('settings.language.group')">
            <SettingsRow
              for="settings-language"
              :label="t('settings.language.label')"
            >
              <LanguageSelect
                id="settings-language"
                v-model="locale"
                class="settings-page__control"
              />
            </SettingsRow>
          </BaseGroupBox>
          <BaseGroupBox v-if="canChangeTheme" data-guide="settings-appearance" :title="t('settingsLayout.appearance.group')">
            <SettingsRow
              for="settings-theme"
              :label="t('settingsLayout.appearance.label')"
            >
              <BaseComboBox
                id="settings-theme"
                :model-value="theme"
                :options="themeOptions"
                @update:model-value="changeTheme"
              />
            </SettingsRow>
          </BaseGroupBox>
          <BaseGroupBox data-guide="settings-review" :title="t('settingsLayout.resolution.group')">
            <SettingsRow
              for="settings-review-mode"
              :label="t('settingsLayout.resolution.label')"
              :description="t('settingsLayout.resolution.hint')"
            >
              <ReviewModeSetting id="settings-review-mode" />
            </SettingsRow>
          </BaseGroupBox>
          <AppUpdater data-guide="settings-updater" />
        </template>
        <template v-else-if="section === 'account'">
          <CloudAccountEditor />
        </template>
      </section>
    </BaseTabs>
  </div>
</template>
