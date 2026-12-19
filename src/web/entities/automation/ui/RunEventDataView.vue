<script setup lang="ts">
import { JsonRecordInspector, uiLocaleKey, useUiLocale, type JsonInspectorRecord } from '@remakelive/ui/advanced';
import { computed, provide, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import type { BehaviorRun } from '../../../../automation/behavior/types.ts';

const props = defineProps<{
  runs: readonly BehaviorRun[];
  index: number;
  /** The list is hidden while inspecting: label the exit as "back to list". */
  back?: boolean;
}>();
const emit = defineEmits<{ navigate: [index: number]; close: [] }>();
const { t } = useI18n();
const compact = ref(true);

// Keep the run-specific labels in this inspector without changing other record viewers.
const ui = useUiLocale();
const runMessages: Record<string, string> = {
  'recordInspector.previous': 'automations.eventData.previous',
  'recordInspector.next': 'automations.eventData.next',
  'recordInspector.back': 'automations.eventData.back',
  'recordInspector.close': 'automations.eventData.hide',
  'recordInspector.missing': 'automations.eventData.empty',
};
provide(uiLocaleKey, { ...ui, t: (key, params) => ui.t(runMessages[key] ?? key, params) });

// Keep every run in the navigation order, including old host snapshots without event data.
const records = computed<JsonInspectorRecord[]>(() => props.runs.map(run => ({
  id: run.id,
  label: t('automations.eventData.label'),
  source: run.eventSource ? t(`automations.test.sources.${run.eventSource}`) : undefined,
  value: run.eventData ?? undefined,
})));
</script>

<template>
  <JsonRecordInspector
    v-model:compact="compact"
    class="run-event-data"
    :records="records"
    :index="index"
    :back="back"
    @update:index="emit('navigate', $event)"
    @close="emit('close')"
  />
</template>
