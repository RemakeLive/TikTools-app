<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { defaultAppearance } from '@remakelive/ui/themes';
import {
  appThemePresets, appAppearanceTokens, themeAppearance, tuningChoices, tuningRanges, type AppearanceTuning,
} from '@/shared/lib/app-appearance.ts';
import { parseThemeJson, systemTheme, type AppAppearancePreference } from '@/shared/lib/app-theme.ts';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import BaseComboBox from '@/shared/ui/combo-box/BaseComboBox.vue';
import BaseDialog from '@/shared/ui/dialog/BaseDialog.vue';
import BaseSlider from '@/shared/ui/slider/BaseSlider.vue';
import BaseTextArea from '@/shared/ui/text-area/BaseTextArea.vue';
import SettingsRow from '@/shared/ui/settings-row/SettingsRow.vue';

const props = defineProps<{ appearance: AppAppearancePreference }>();
const emit = defineEmits<{ apply: [value: AppAppearancePreference] }>();
const { t } = useI18n();
const label = (key: string) => t('settingsLayout.workspace.' + key);
const gallery = ref(false);
const customize = ref(false);
const json = ref('');
const invalid = ref(false);
const area = useTemplateRef('area');
const values = computed(() => ({
  ...(themeAppearance(props.appearance.preset) ?? { ...defaultAppearance(), radius: 3 }),
  ...props.appearance.tuning,
}));
const previews = computed(() => gallery.value ? appThemePresets.map(preset => {
  const mode = themeAppearance(preset)?.mode ?? preset;
  const light = mode === 'light' || (mode === 'system' && systemTheme() === 'light');
  const tokens = appAppearanceTokens(preset, 'default', light ? 'light' : 'dark');
  return {
    preset,
    style: {
      '--preview-bg': tokens['--color-bg-app'] ?? (light ? '#f5f6f8' : '#1b1d23'),
      '--preview-panel': tokens['--color-bg-panel'] ?? (light ? '#ffffff' : '#25272f'),
      '--preview-ink': tokens['--color-text'] ?? (light ? '#1d2230' : '#f2f3f5'),
      '--preview-accent': tokens['--color-accent'] ?? '#2a4ab4',
    },
  };
}) : []);
function tune(changes: AppearanceTuning) {
  emit('apply', { ...props.appearance, tuning: { ...props.appearance.tuning, ...changes } });
}
async function exportJson() {
  invalid.value = false;
  json.value = JSON.stringify({ version: 1, appearance: props.appearance }, null, 2);
  await nextTick();
  area.value?.select();
}
function importJson() {
  const preference = parseThemeJson(json.value);
  invalid.value = !preference;
  if (preference) {
    emit('apply', preference);
    customize.value = false;
  }
}
</script>

<template>
  <div class="appearance-actions">
    <BaseButton @click="gallery = true">{{ label('gallery') }}</BaseButton>
    <BaseButton @click="customize = true">{{ label('customize') }}</BaseButton>
  </div>
  <BaseDialog v-model:open="gallery" :title="label('gallery')" :width="760" mobile-fullscreen>
    <div class="appearance-gallery">
      <BaseButton
        v-for="{ preset, style } in previews" :key="preset" class="appearance-tile"
        :pressed="appearance.preset === preset" :data-preset="preset"
        @click="emit('apply', { preset, accent: 'default' }); gallery = false"
      >
        <span class="appearance-sample" :style="style" aria-hidden="true"><span /></span>
        {{ t('settingsLayout.appearance.themes.' + preset) }}
      </BaseButton>
    </div>
  </BaseDialog>
  <BaseDialog v-model:open="customize" :title="label('customize')" mobile-fullscreen>
    <div class="appearance-controls">
      <SettingsRow
        v-for="([min, max], field) in tuningRanges" :key="field" :for="'theme-' + field"
        :label="label(field === 'fontSize' ? 'size' : field)"
      >
        <BaseSlider
          :id="'theme-' + field" :min="min" :max="max" :step="1"
          :model-value="values[field]" @update:model-value="tune({ [field]: $event })"
        />
        <output :for="'theme-' + field">{{ values[field] }} px</output>
      </SettingsRow>
      <SettingsRow v-for="(choices, field) in tuningChoices" :key="field" :for="'theme-' + field" :label="label(field)">
        <BaseComboBox
          :id="'theme-' + field" :options="choices.map(value => ({ value, label: label(value) }))"
          :model-value="values[field]" @update:model-value="$event && tune({ [field]: $event })"
        />
      </SettingsRow>
      <BaseButton @click="emit('apply', { preset: 'dark', accent: 'default' })">{{ label('restore') }}</BaseButton>
      <label for="theme-json">{{ label('json') }}</label>
      <BaseTextArea
        id="theme-json" ref="area" v-model="json" monospace :invalid="invalid"
        @update:model-value="invalid = false"
      />
      <span v-if="invalid" role="alert">{{ label('invalid') }}</span>
      <div class="appearance-actions">
        <BaseButton @click="exportJson">{{ label('exportJson') }}</BaseButton>
        <BaseButton :disabled="!json.trim()" @click="importJson">{{ label('importJson') }}</BaseButton>
      </div>
    </div>
  </BaseDialog>
</template>
