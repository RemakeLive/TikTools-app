<script setup lang="ts">
import { inject, useTemplateRef, computed, defineComponent, h, markRaw, type Component } from 'vue';
import { SettingsSection } from '@remakelive/ui';
import { useHostedWorkspace } from '@/shared/model/hosted-workspace.ts';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import BaseSegmented from '@/shared/ui/segmented/BaseSegmented.vue';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter } from 'vue-router';
import { guideAction } from '@/features/guided-help/model/guide-vocabulary.ts';
import { useGuideActions } from '@/features/guided-help/model/use-guide-actions.ts';
import { useLocaleStore } from '@/shared/i18n/locale-store.ts';
import { startupLoginKey } from '@/features/cloud-account/model/startup-login.ts';
import BaseSwitch from '@/shared/ui/switch/BaseSwitch.vue';
import CloudAccountEditor from '@/features/cloud-account/ui/CloudAccountEditor.vue';
import DesktopWebAccount from '@/features/cloud-account/ui/DesktopWebAccount.vue';
import PortableAccount from '@/features/cloud-account/ui/PortableAccount.vue';
import AppUpdater from '@/features/app-updater/ui/AppUpdater.vue';
import LanguageSelect from '@/features/change-language/ui/LanguageSelect.vue';
import type { Locale } from '@/shared/i18n/i18n.ts';
import { currentAppAppearance, setAppAppearancePreference } from '@/shared/lib/app-theme.ts';
import { appAccentColors, appThemePresets, presetAccent, type AppAccent, type AppThemePreset } from '@/shared/lib/app-appearance.ts';
import AppearanceStudio from './AppearanceStudio.vue';
import AppearanceSample from './AppearanceSample.vue';
import SettingsRow from '@/shared/ui/settings-row/SettingsRow.vue';
import BaseComboBox from '@/shared/ui/combo-box/BaseComboBox.vue';
import IconCloudUpload from '@/shared/ui/icon/icons/IconCloudUpload.vue';
import IconGitMerge from '@/shared/ui/icon/icons/IconGitMerge.vue';
import IconGear from '@/shared/ui/icon/icons/IconGear.vue';
import IconGlobe from '@/shared/ui/icon/icons/IconGlobe.vue';
import IconSliders from '@/shared/ui/icon/icons/IconSliders.vue';
import IconUser from '@/shared/ui/icon/icons/IconUser.vue';
import ReviewModeSetting from '@/features/review-shared/ui/ReviewModeSetting.vue';
import BaseTabs from '@/shared/ui/tabs/BaseTabs.vue';

/**
 * Settings keeps what belongs to the application itself. Plugin preferences, webhooks,
 * variables and cloud documents live in the area they configure.
 */
type SectionId = 'general' | 'account';

const sections: ReadonlyArray<{ id: SectionId; icon: Component }> = [
  { id: 'general', icon: markRaw(IconGear) },
  { id: 'account', icon: markRaw(IconUser) },
];

const { t } = useI18n();
const hosted = useHostedWorkspace();
const webCopy = hosted?.copy;
const lightPreview = () => h(AppearanceSample, { preset: 'tiktoolsLight' });
const darkPreview = () => h(AppearanceSample, { preset: 'tiktoolsDark' });
const systemPreview = () => h(AppearanceSample, { preset: 'tiktoolsLight', split: 'tiktoolsDark' });
const webThemes = computed(() => webCopy ? [
  { value: 'light', label: webCopy.value.themeLight, icon: lightPreview },
  { value: 'dark', label: webCopy.value.themeDark, icon: darkPreview },
  { value: 'system', label: webCopy.value.themeSystem, icon: systemPreview },
] : []);
const route = useRoute();
const router = useRouter();
const localeStore = useLocaleStore();
const startupLogin = inject(startupLoginKey, null);
const desktopAccount = window.__tiktoolsWebAccountAvailable === true;

const tabs = computed(() => sections.map((entry) => ({ value: entry.id, label: t(`settingsLayout.labels.${entry.id}`), icon: entry.icon })));

// An unknown (or moved) section lands on General; the router redirects the links of moved areas.
const section = computed<SectionId>({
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
      :label="t('settingsLayout.section')"
      :tabs="tabs"
    >
      <section
        class="settings-page__content"
        :aria-label="t(`settingsLayout.labels.${section}`)"
        :key="section"
      >
        <template v-if="section === 'general'">
          <SettingsSection data-guide="settings-language" :title="t('settings.language.group')">
            <template #icon><IconGlobe /></template>
            <SettingsRow
              for="settings-language"
              :label="t('settings.language.label')"
              :description="t('settingsLayout.scope.language')"
            >
              <LanguageSelect id="settings-language" v-model="locale" />
            </SettingsRow>
          </SettingsSection>
          <SettingsSection v-if="hosted && webCopy" data-guide="settings-appearance" :title="t('settingsLayout.appearance.group')">
            <template #icon><IconSliders /></template>
            <SettingsRow :label="webCopy.theme" :description="t('settingsLayout.scope.system')" class="settings-page__themes">
              <BaseSegmented
                v-model="hosted.theme.value"
                :aria-label="webCopy.theme"
                :options="webThemes"
                :disabled="hosted.saving.value"
              />
            </SettingsRow>
            <SettingsRow data-guide="settings-motion" :label="webCopy.reducedMotion" :description="t('settingsLayout.scope.motion')" for="settings-motion" toggle>
              <BaseSwitch
                id="settings-motion"
                v-model="hosted.reducedMotion.value"
                :aria-label="webCopy.reducedMotion"
                :disabled="hosted.saving.value"
              />
            </SettingsRow>
            <template #footer>
              <span class="settings-page__scope">{{ t('settingsLayout.scope.cloud') }}</span>
              <BaseButton
                variant="primary"
                :aria-busy="hosted.saving.value"
                :disabled="hosted.saving.value"
                data-guide="settings-save"
                @click="hosted.savePreferences()"
              >
                <template #icon><IconCloudUpload /></template>
                {{ webCopy.savePreferences }}
              </BaseButton>
            </template>
          </SettingsSection>
          <SettingsSection v-else data-guide="settings-appearance" :title="t('settingsLayout.appearance.group')">
            <template #icon><IconSliders /></template>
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
            <template #footer>
              <AppearanceStudio :appearance="appearance" @apply="applyAppearance" />
            </template>
          </SettingsSection>
          <SettingsSection v-if="!hosted" data-guide="settings-review" :title="t('settingsLayout.resolution.group')">
            <template #icon><IconGitMerge /></template>
            <SettingsRow
              for="settings-review-mode"
              :label="t('settingsLayout.resolution.label')"
              :description="t('settingsLayout.resolution.hint')"
            >
              <ReviewModeSetting id="settings-review-mode" />
            </SettingsRow>
          </SettingsSection>
          <SettingsSection v-if="startupLogin" :title="t('settingsLayout.labels.account')">
            <template #icon><IconUser /></template>
            <SettingsRow for="settings-startup-login" :label="startupLogin.label" toggle>
              <BaseSwitch id="settings-startup-login" v-model="startupLogin.enabled.value" :aria-label="startupLogin.label" />
            </SettingsRow>
          </SettingsSection>
          <AppUpdater v-if="!hosted" data-guide="settings-updater" />
        </template>
        <template v-else-if="section === 'account'">
          <PortableAccount
            v-if="hosted"
            :email="hosted.email.value"
            :documents="hosted.documents.rows.value"
            :files="hosted.documents"
            :membership="hosted.membership"
            :busy="hosted.saving.value"
          />
          <DesktopWebAccount v-else-if="desktopAccount">
            <CloudAccountEditor />
          </DesktopWebAccount>
          <CloudAccountEditor v-else />
        </template>
      </section>
    </BaseTabs>
  </div>
</template>
