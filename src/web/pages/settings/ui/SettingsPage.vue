<script setup lang="ts">
import { inject, useTemplateRef, computed, defineComponent, h, markRaw, type Component } from 'vue';
import { useHostedWorkspace } from '@/shared/model/hosted-workspace.ts';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import BaseSegmented from '@/shared/ui/segmented/BaseSegmented.vue';
import BaseCheckbox from '@/shared/ui/checkbox/BaseCheckbox.vue';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter } from 'vue-router';
import { guideAction } from '@/features/guided-help/model/guide-vocabulary.ts';
import { useGuideActions } from '@/features/guided-help/model/use-guide-actions.ts';
import { useLocaleStore } from '@/shared/i18n/locale-store.ts';
import { startupLoginKey } from '@/features/cloud-account/model/startup-login.ts';
import BaseSwitch from '@/shared/ui/switch/BaseSwitch.vue';
import CloudAccountEditor from '@/features/cloud-account/ui/CloudAccountEditor.vue';
import DesktopWebAccount from '@/features/cloud-account/ui/DesktopWebAccount.vue';
import AppUpdater from '@/features/app-updater/ui/AppUpdater.vue';
import LanguageSelect from '@/features/change-language/ui/LanguageSelect.vue';
import type { Locale } from '@/shared/i18n/i18n.ts';
import { currentAppAppearance, setAppAppearancePreference } from '@/shared/lib/app-theme.ts';
import { appAccentColors, appThemePresets, presetAccent, type AppAccent, type AppThemePreset } from '@/shared/lib/app-appearance.ts';
import AppearanceStudio from './AppearanceStudio.vue';
import SettingsRow from '@/shared/ui/settings-row/SettingsRow.vue';
import BaseComboBox from '@/shared/ui/combo-box/BaseComboBox.vue';
import BaseGroupBox from '@/shared/ui/group-box/BaseGroupBox.vue';
import IconGear from '@/shared/ui/icon/icons/IconGear.vue';
import IconGlobe from '@/shared/ui/icon/icons/IconGlobe.vue';
import ReviewModeSetting from '@/features/review-shared/ui/ReviewModeSetting.vue';
import BaseTabs from '@/shared/ui/tabs/BaseTabs.vue';

/**
 * Settings keeps what belongs to the application itself. Plugin preferences, webhooks,
 * variables and cloud documents live in the area they configure.
 */
type SettingsSection = 'general' | 'account';

const sections: ReadonlyArray<{ id: SettingsSection; icon: Component }> = [
  { id: 'general', icon: markRaw(IconGear) },
  { id: 'account', icon: markRaw(IconGlobe) },
];

const { t } = useI18n();
const hosted = useHostedWorkspace();
const webCopy = hosted?.copy;
const webThemes = computed(() => webCopy ? [
  { value: 'light', label: webCopy.value.themeLight },
  { value: 'dark', label: webCopy.value.themeDark },
  { value: 'system', label: webCopy.value.themeSystem },
] : []);
const route = useRoute();
const router = useRouter();
const localeStore = useLocaleStore();
const startupLogin = inject(startupLoginKey, null);
const desktopAccount = window.__tiktoolsWebAccountAvailable === true;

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

// Keep the controls in sync when the documentation frame changes theme.
const appearance = computed(currentAppAppearance);
function swatch(color: string) {
  return markRaw(defineComponent({ name: 'AppearanceSwatch', setup: () => () => h('span', {
    class: 'settings-page__swatch', style: { backgroundColor: color }, 'aria-hidden': 'true',
  }) }));
}
const themeIcons = Object.fromEntries(appThemePresets.map(preset => [preset, swatch(presetAccent(preset))]));
const accentIcons = Object.fromEntries(appAccentColors.map(color => [color, swatch(color)]));
const themeOptions = computed(() => appThemePresets.map(preset => ({
  value: preset, label: t(`settingsLayout.appearance.themes.${preset}`), icon: themeIcons[preset],
})));
const accentOptions = computed(() => [
  { value: 'default' as const, label: t('settingsLayout.appearance.themeDefault'), icon: themeIcons[appearance.value.preset] },
  ...appAccentColors.map(color => ({ value: color, label: t(`settingsLayout.appearance.accents.${color.slice(1)}`), icon: accentIcons[color] })),
]);
function applyAppearance(value: typeof appearance.value): void {
  setAppAppearancePreference(value);
}
function changeTheme(value: AppThemePreset | undefined): void {
  if (!value) return;
  applyAppearance({ preset: value, accent: 'default' });
}
function changeAccent(value: AppAccent | undefined): void {
  if (!value) return;
  applyAppearance({ ...appearance.value, accent: value });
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
          <BaseGroupBox v-if="hosted && webCopy" data-guide="settings-appearance" :title="webCopy.preferences">
            <SettingsRow :label="webCopy.theme">
              <BaseSegmented v-model="hosted.theme.value" :options="webThemes" />
            </SettingsRow>
            <SettingsRow :label="webCopy.reducedMotion" for="settings-motion" toggle>
              <BaseCheckbox id="settings-motion" v-model="hosted.reducedMotion.value" :aria-label="webCopy.reducedMotion" />
            </SettingsRow>
            <BaseButton variant="primary" :disabled="hosted.saving.value" @click="hosted.savePreferences()">
              {{ webCopy.savePreferences }}
            </BaseButton>
          </BaseGroupBox>
          <BaseGroupBox v-else data-guide="settings-appearance" :title="t('settingsLayout.appearance.group')">
            <SettingsRow
              for="settings-theme"
              :label="t('settingsLayout.appearance.label')"
            >
              <BaseComboBox
                id="settings-theme"
                :model-value="appearance.preset"
                :options="themeOptions"
                @update:model-value="changeTheme"
              />
            </SettingsRow>
            <SettingsRow for="settings-accent" :label="t('settingsLayout.appearance.accent')">
              <BaseComboBox id="settings-accent" :model-value="appearance.accent" :options="accentOptions" @update:model-value="changeAccent" />
            </SettingsRow>
            <AppearanceStudio :appearance="appearance" @apply="applyAppearance" />
          </BaseGroupBox>
          <BaseGroupBox v-if="!hosted" data-guide="settings-review" :title="t('settingsLayout.resolution.group')">
            <SettingsRow
              for="settings-review-mode"
              :label="t('settingsLayout.resolution.label')"
              :description="t('settingsLayout.resolution.hint')"
            >
              <ReviewModeSetting id="settings-review-mode" />
            </SettingsRow>
          </BaseGroupBox>
          <BaseGroupBox v-if="startupLogin" :title="t('settingsLayout.labels.account')">
            <SettingsRow for="settings-startup-login" :label="startupLogin.label" toggle>
              <BaseSwitch id="settings-startup-login" v-model="startupLogin.enabled.value" :aria-label="startupLogin.label" />
            </SettingsRow>
          </BaseGroupBox>
          <AppUpdater v-if="!hosted" data-guide="settings-updater" />
        </template>
        <template v-else-if="section === 'account'">
          <BaseGroupBox v-if="hosted && webCopy" :title="webCopy.documents">
            <p v-if="!hosted.documents.value.length">{{ webCopy.documentsEmpty }}</p>
            <ul v-else>
              <li v-for="record in hosted.documents.value" :key="record.id">{{ record.id }} · r{{ record.revision }}</li>
            </ul>
            <BaseButton @click="hosted.signOut()">{{ webCopy.signOut }}</BaseButton>
          </BaseGroupBox>
          <DesktopWebAccount v-else-if="desktopAccount">
            <CloudAccountEditor />
          </DesktopWebAccount>
          <CloudAccountEditor v-else />
        </template>
      </section>
    </BaseTabs>
  </div>
</template>
