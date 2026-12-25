<script setup lang="ts">
import BaseBackButton from '@/shared/ui/button/BaseBackButton.vue';
import { computed } from 'vue';
import type { BehaviorSnapshot, LiveEvent, LiveAction } from '@automation/behavior/types.ts';
import type { AutomationEdit } from '@/features/edit-automation-record/model/automation-editor.ts';
import type { AutomationControls } from '@/features/manage-automations/model/use-automation-controls.ts';
import { automationTriggerMatches } from '@/entities/automation/lib/automation-records.ts';
import { eventCaptures } from '@/entities/automation/lib/conditions.ts';
import ActionEditor from '@/features/edit-automation-action/ui/ActionEditor.vue';
import EventEditor from '@/features/edit-automation-event/ui/EventEditor.vue';
import type { SearchOption } from '@/shared/ui/search-select/search-option.ts';
import type { EditingRecord } from '../model/editing-record.ts';

const props = defineProps<{
  editing: EditingRecord;
  state: AutomationEdit | null;
  saveBlocked: boolean;
  snapshot: BehaviorSnapshot;
  actions: readonly LiveAction[];
  eventTypes: NonNullable<BehaviorSnapshot['eventTypes']>;
  gifts: readonly SearchOption[];
  viewers: readonly SearchOption[];
  automation: Pick<AutomationControls, 'testRuns' | 'hotkeyStatus' | 'error' | 'testEvent' | 'fireEvent' | 'globals' | 'globalTypes' | 'actionOptions' | 'actionOptionErrors' | 'openMediaPicker' | 'testAction' | 'loadOptions'>;
}>();
const emit = defineEmits<{
  saveEvent: [event: LiveEvent];
  saveAction: [action: LiveAction];
  change: [record: LiveEvent | LiveAction];
  draftInvalid: [invalid: boolean];
  remove: [kind: 'events' | 'actions', id: string];
  compare: [];
  close: [];
}>();
const eventBaseline = computed(() => props.state?.kind === 'event' ? props.state.base as LiveEvent | null : null);
const actionBaseline = computed(() => props.state?.kind === 'action' ? props.state.base as LiveAction | null : null);
const linkedEvents = computed(() => {
  const editing = props.editing;
  return editing.kind === 'action' ? props.snapshot.events.filter(event => event.actionIds.includes(editing.record.id)) : [];
});
const actionTriggers = computed(() => [...new Set(linkedEvents.value.map(event => event.trigger))]);
const liveData = computed(() => {
  if (props.editing.kind !== 'action' || actionTriggers.value.length !== 1) return undefined;
  return props.automation.testRuns.value.findLast(run => run.eventSource === 'live' && run.status === 'ok'
    && linkedEvents.value.some(event => event.id === run.eventId && automationTriggerMatches(event.trigger, run.eventName)))?.eventData;
});

/** Captures exposed by the events that reference the action being edited. */
const actionCaptures = computed(() => {
  const paths = new Set<string>();
  for (const event of linkedEvents.value) {
    for (const path of eventCaptures(event)) paths.add(path);
  }
  return [...paths];
});
</script>

<template>
  <EventEditor
    v-if="editing.kind === 'event'"
    data-guide="automation-editor"
    :key="state?.token"
    :baseline="eventBaseline ?? undefined"
    :busy="state?.busy"
    :save-blocked="saveBlocked"
    :event="editing.record"
    :is-new="editing.isNew"
    :actions="actions"
    :event-types="eventTypes"
    :gifts="gifts"
    :viewers="viewers"
    :test-runs="automation.testRuns.value"
    :hotkey-status="automation.hotkeyStatus.value"
    :error="automation.error.value"
    @save="emit('saveEvent', $event)"
    @compare="emit('compare')"
    @change="emit('change', $event)"
    @delete="emit('remove', 'events', $event)"
    @test="automation.testEvent"
    @fire="automation.fireEvent"
  >
    <template #leading>
      <BaseBackButton
        data-guide="automation-editor-close"
        @back="emit('close')"
      />
    </template>
  </EventEditor>
  <ActionEditor
    v-else
    data-guide="automation-editor"
    :key="state?.token"
    :baseline="actionBaseline ?? undefined"
    :busy="state?.busy"
    :save-blocked="saveBlocked"
    :action="editing.record"
    :is-new="editing.isNew"
    :action-types="snapshot.actionTypes"
    :test-runs="automation.testRuns.value"
    :globals="automation.globals.value"
    :action-options="automation.actionOptions.value"
    :action-option-errors="automation.actionOptionErrors.value"
    :open-media-picker="automation.openMediaPicker"
    :captures="actionCaptures"
    :triggers="actionTriggers"
    :live-data="liveData"
    :global-types="automation.globalTypes.value"
    :error="automation.error.value"
    @save="emit('saveAction', $event)"
    @draft-invalid="emit('draftInvalid', $event)"
    @compare="emit('compare')"
    @change="emit('change', $event)"
    @delete="emit('remove', 'actions', $event)"
    @test="automation.testAction"
    @load-options="automation.loadOptions"
  >
    <template #leading>
      <BaseBackButton
        data-guide="automation-editor-close"
        @back="emit('close')"
      />
    </template>
  </ActionEditor>
</template>
