<script setup lang="ts">
import { createRequestScope } from '@/shared/lib/request-scope.ts';
import { computed, inject, onBeforeUnmount, ref, watch } from 'vue';
import { liveTopic } from '@automation/live-topics.ts';
import { useHostedWorkspace } from '@/shared/model/hosted-workspace.ts';
import { isHostedTrigger } from '@/web-app/triggers.ts';
import type { LiveAction, LiveEvent, PluginEventType } from '@automation/behavior/types.ts';
import { cloneRecord } from '@/entities/automation/lib/automation-records.ts';
import { editableConditions, liveRuleScope } from '@/entities/automation/lib/live-rule-scope.ts';
import { useAutomationText } from '@/entities/automation/model/use-automation-text.ts';
import { previewLiveImport } from '@/entities/rule-template/model/live-import-preview.ts';
import { controlClientKey } from '@/shared/api/use-control-client.ts';
import BaseAlert from '@/shared/ui/alert/BaseAlert.vue';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import BaseConfirmDialog from '@/shared/ui/dialog/BaseConfirmDialog.vue';
import BaseSearchSelect from '@/shared/ui/search-select/BaseSearchSelect.vue';
import type { SearchOption } from '@/shared/ui/search-select/search-option.ts';

const props = defineProps<{
  id: string;
  event: LiveEvent;
  eventTypes: readonly PluginEventType[];
  actions: readonly LiveAction[];
  busy?: boolean;
}>();
const emit = defineEmits<{ change: [patch: Partial<LiveEvent>] }>();
const { t, triggers, triggerName } = useAutomationText();
const hosted = useHostedWorkspace();
const client = inject(controlClientKey, null);
const scope = computed(() => liveRuleScope(props.event));
const canonical = computed(() => liveTopic(props.event.trigger)?.id);
const checking = ref(false);
const retained = ref(false);
const confirmOpen = ref(false);
const requested = ref('');
const leavingLive = computed(() => !!requested.value && !liveTopic(requested.value));
const confirmationLabel = computed(() => leavingLive.value
  ? t('automations.event.changeTrigger')
  : t('automations.event.widen'));
const confirmationMessage = computed(() => leavingLive.value
  ? t('automations.event.leaveLiveHint', { trigger: triggerName(requested.value, props.eventTypes) })
  : t('automations.event.widenHint', { trigger: requested.value }));
const reviewScope = createRequestScope();

const triggerOptions = computed(() => {
  const options: SearchOption[] = triggers(props.eventTypes)
    .filter(option => !hosted || isHostedTrigger(option.value))
    .map((option) => ({
      value: option.value,
      label: hosted && option.value === 'live.room_notice' ? hosted.copy.value.kickReward
        : option.plugin ? `${option.label} (${option.plugin})` : option.label,
    }));
  // Legacy provider triggers remain readable without offering them for new rules.
  const value = props.event.trigger;
  if (value && !options.some(option => option.value === value)) {
    const label = triggerName(value, props.eventTypes);
    options.unshift({ value, label: scope.value === 'legacy' ? label + ' · TikTok' : label, disabled: true });
  }
  return options;
});

function reset(): void {
  reviewScope.invalidate();
  checking.value = false;
  retained.value = false;
  confirmOpen.value = false;
  requested.value = '';
}

// A refresh of unrelated actions must not dismiss an open confirmation.
const linkedActions = computed(() => props.event.actionIds.flatMap(id => props.actions.find(action => action.id === id) ?? []));
watch([() => props.event, () => props.busy], reset, { deep: true, flush: 'sync' });
watch(linkedActions, () => { if (checking.value) reset(); }, { deep: true, flush: 'sync' });
onBeforeUnmount(reset);

// Ask the same native policy as library import, with every referenced action
// in execution order. Only draft trigger and condition fields may change.
async function review(): Promise<void> {
  if (checking.value || props.busy || scope.value !== 'legacy') return;
  const event = cloneRecord(props.event);
  const actions = linkedActions.value;
  if (!client || actions.length !== event.actionIds.length) {
    retained.value = true;
    return;
  }
  const current = reviewScope.begin();
  checking.value = true;
  try {
    const preview = await previewLiveImport(client, [{ event, actions: cloneRecord(actions) }]);
    if (!current.isCurrent()) return;
    const next = preview.entries[0]?.event;
    if (preview.diagnostics?.normalized === 1 && next && next.trigger === canonical.value
        && next.matchMode === event.matchMode && Array.isArray(next.filters) && liveRuleScope(next)) {
      emit('change', { trigger: next.trigger, filters: next.filters, anyOf: next.anyOf });
    } else retained.value = true;
  } catch {
    if (current.isCurrent()) retained.value = true;
  } finally {
    if (current.isCurrent()) checking.value = false;
  }
}

function askToWiden(trigger: string): void {
  requested.value = trigger;
  confirmOpen.value = true;
}

function select(trigger: string): void {
  if (!trigger || trigger === props.event.trigger || checking.value || (hosted && !isHostedTrigger(trigger))) return;
  if (scope.value === 'legacy' || (scope.value && !liveTopic(trigger))) {
    if (trigger === canonical.value) void review();
    else askToWiden(trigger);
    return;
  }
  emit('change', { trigger });
}

function widen(): void {
  if (requested.value && !props.busy) {
    emit('change', { ...editableConditions(props.event), trigger: requested.value });
  }
  reset();
}
</script>

<template>
  <BaseSearchSelect
    :id="id"
    data-guide="event-editor-trigger"
    :model-value="event.trigger"
    :options="triggerOptions"
    :disabled="checking"
    :title="event.trigger"
    :aria-description="event.trigger"
    :aria-label="t('automations.event.trigger')"
    @update:model-value="select"
  />
  <div v-if="scope && canonical" class="event-editor__provider">
    <span>{{ t(scope === 'legacy' ? 'automations.event.oldScope' : 'automations.event.nativeScope') }}</span>
    <BaseButton v-if="scope === 'legacy'" size="sm" :disabled="checking || busy" @click="review">
      {{ t('automations.event.convertLive') }}
    </BaseButton>
    <BaseButton
      v-if="scope !== 'legacy' || retained"
      variant="ghost"
      size="sm"
      :disabled="checking || busy"
      @click="askToWiden(canonical)"
    >
      {{ t('automations.event.widen') }}
    </BaseButton>
  </div>
  <BaseAlert v-if="retained" inline compact tone="warning" :title="t('automations.event.retained')" />
  <BaseConfirmDialog
    v-model:open="confirmOpen"
    :title="confirmationLabel"
    :message="confirmationMessage"
    :confirm-label="confirmationLabel"
    :busy="busy"
    @confirm="widen"
  />
</template>
