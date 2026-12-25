<script setup lang="ts">
import BaseAlert from '@/shared/ui/alert/BaseAlert.vue';
import { SchemaSettingsEditor } from '@remakelive/ui/advanced';
import { computed, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import type { JsonObject } from '@automation/types.ts';
import type { ActionOptionItem, OpenMediaPicker, PluginSettingValues } from '@shared/messages.ts';
import { toSettingValues } from '@shared/settings-values.ts';
import { fieldOptionsFor, optionSources } from '@/entities/plugin/lib/plugin-options.ts';
import { pluginIcon } from '@/shared/ui/icon/plugin-icon-registry.ts';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import { portableHints, usePortableSchema } from '@/shared/ui/schema-form/lib/remake-schema.ts';
import { scalarDefaultSchema } from '@/shared/ui/schema-form/lib/schema-fields.ts';
import type { PluginSettingsState } from '@/types.ts';

const props = withDefaults(
  defineProps<{
    pluginId: string;
    settings?: PluginSettingsState;
    actionOptions: Readonly<Record<string, ActionOptionItem[]>>;
    openMediaPicker?: OpenMediaPicker;
    /** Id of the plugin's `*.test_connection` action; null hides the check button. */
    testActionId?: string | null;
    saving?: boolean;
    savedRevision?: number;
    testing?: boolean;
    testResult?: { ok: boolean; text: string } | null;
  }>(),
  { settings: undefined, openMediaPicker: undefined, testActionId: null, testing: false, testResult: null },
);

const emit = defineEmits<{
  loadSettings: [pluginId: string];
  loadOptions: [source: string];
  save: [pluginId: string, values: PluginSettingValues];
  test: [pluginId: string];
  dirtyChange: [dirty: boolean];
}>();

const { t } = useI18n();
const adapter = usePortableSchema();
const schema = computed(() => scalarDefaultSchema(props.settings?.schema ?? {}));
const hints = computed(() => portableHints(props.settings?.uiHints));
const fieldOptions = computed(() => adapter.fieldOptions(fieldOptionsFor(props.settings?.uiHints, props.actionOptions)));
const saved = ref(false);

// Settings validation, labels and typed values belong to the shared editor.
// The optional icon and tone are TikTools-specific presentation metadata.
const decorations = computed(() => {
  const result = new Map<string, { icon: string; tone?: string }>();
  const raw = props.settings?.uiHints?.presets;
  if (!Array.isArray(raw)) return result;
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    if (typeof entry.id !== 'string' || typeof entry.icon !== 'string' || result.has(entry.id)) continue;
    result.set(entry.id, { icon: entry.icon, tone: typeof entry.tone === 'string' ? entry.tone : undefined });
  }
  return result;
});

function requestOptions(): void {
  for (const source of optionSources(props.settings?.uiHints)) emit('loadOptions', source);
}

function save(values: JsonObject): void {
  emit('save', props.pluginId, toSettingValues(values));
}

watch(() => props.savedRevision, () => { saved.value = true; });
watch(() => props.settings?.uiHints, requestOptions);
watch(
  () => props.pluginId,
  () => {
    saved.value = false;
    if (!props.settings) emit('loadSettings', props.pluginId);
  },
);

onMounted(() => {
  if (!props.settings) emit('loadSettings', props.pluginId);
  requestOptions();
});
</script>

<template>
  <div class="plugin-settings">
    <p
      v-if="!settings"
      class="plugin-settings__loading"
    >
      {{ t('plugins.settings.loading') }}
    </p>
    <SchemaSettingsEditor
      v-else
      :key="`${pluginId}:${savedRevision}`"
      :model-value="settings.values"
      :schema="schema"
      :ui-hints="hints"
      :field-options="fieldOptions"
      :open-media-picker="openMediaPicker"
      :saving="saving"
      switches
      @change="saved = false"
      @dirty-change="emit('dirtyChange', $event)"
      @save="save"
    >
      <template #preset="{ preset, active, disabled, apply }">
        <BaseButton
          :disabled="disabled"
          variant="ghost"
          role="radio"
          :aria-checked="active"
          class="plugin-settings__preset-card"
          :class="{ 'plugin-settings__preset-card--active': active }"
          @click="apply()"
        >
          <component
            :is="pluginIcon(decorations.get(preset.id)?.icon)"
            v-if="decorations.get(preset.id)?.icon"
            class="plugin-settings__preset-icon"
            :data-tone="decorations.get(preset.id)?.tone"
            aria-hidden="true"
          />
          <span class="plugin-settings__preset-text">
            <span class="plugin-settings__preset-label">{{ preset.label }}</span>
            <span
              v-if="preset.hint"
              class="plugin-settings__preset-hint"
            >{{ preset.hint }}</span>
          </span>
        </BaseButton>
      </template>
      <template #actions="{ dirty, invalid, disabled }">
        <BaseButton
          v-if="testActionId"
          :disabled="dirty || invalid || disabled || testing"
          :title="dirty ? t('plugins.settings.saveFirst') : ''"
          @click="emit('test', pluginId)"
        >
          {{ testing ? t('plugins.settings.testing') : t('plugins.settings.test') }}
        </BaseButton>
        <BaseAlert
          v-if="testResult"
          class="plugin-settings__test-result"
          :class="testResult.ok ? 'plugin-settings__test-result--ok' : 'plugin-settings__test-result--error'"
          inline
          tone="info"
          :title="testResult.text"
        />
        <BaseAlert
          v-if="saved && !dirty && !invalid"
          class="plugin-settings__saved"
          inline
          tone="info"
          :title="t('plugins.settings.saved')"
        />
      </template>
    </SchemaSettingsEditor>
  </div>
</template>
