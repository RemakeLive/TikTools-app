<script setup lang="ts">
import { computed, ref } from 'vue';
import { builtinConditionTemplatesFor, hostedConditionTemplatesFor } from '@automation/behavior/builtin-condition-templates.ts';
import { MAX_EVENT_FILTERS } from '@automation/behavior/schema.ts';
import { editableConditions, keepLiveScope, liveRuleScope, type RuleConditions } from '@/entities/automation/lib/live-rule-scope.ts';
import type { EventFilter, LiveEvent } from '@automation/behavior/types.ts';
import type { HotkeyStatusData } from '@shared/messages.ts';
import { rawHotkeyInputHint, requiresRawHotkeyInput } from '@/entities/automation/lib/hotkey-status.ts';
import { useAutomationText } from '@/entities/automation/model/use-automation-text.ts';
import { useHostedWorkspace } from '@/shared/model/hosted-workspace.ts';
import { isHostedEventField } from '@/web-app/triggers.ts';
import BaseAlert from '@/shared/ui/alert/BaseAlert.vue';
import BaseIconButton from '@/shared/ui/button/BaseIconButton.vue';
import IconFile from '@/shared/ui/icon/icons/IconFile.vue';
import type { SearchOption } from '@/shared/ui/search-select/search-option.ts';
import BaseSection from '@/shared/ui/section/BaseSection.vue';
import ConditionsEditor from './ConditionsEditor.vue';
import ConditionTemplateDialog from './ConditionTemplateDialog.vue';
const props = defineProps<{
  event: LiveEvent;
  unsupportedFields?: readonly string[];
  samples?: readonly unknown[];
  gifts: readonly SearchOption[];
  viewers: readonly SearchOption[];
  hotkeyStatus?: HotkeyStatusData | null;
}>();
const emit = defineEmits<{
  change: [patch: RuleConditions];
}>();
const { t } = useAutomationText();
const conditions = computed(() => editableConditions(props.event));
const groupedScope = computed(() => liveRuleScope(props.event) === 'group');
// A positional capture restarts at zero in every group. Only flatten a
// simple OR when later rows carry aliases that survive reindexing.
const flatOr = computed(() => {
  const { filters, matchMode, anyOf } = conditions.value;
  return !groupedScope.value && matchMode === 'or' && !filters.length && anyOf?.length
    && anyOf.every((group, index) => group.length === 1 && (!index || group[0]?.as));
});
const groups = computed(() => flatOr.value ? undefined : conditions.value.anyOf);
const main = computed(() => flatOr.value ? conditions.value.anyOf?.flat() ?? [] : conditions.value.filters);

function apply(next: RuleConditions): void {
  emit('change', keepLiveScope(props.event, next));
}

function editGroup(index: number, filters: EventFilter[]): void {
  const anyOf = [...(groups.value ?? [])];
  if (!anyOf[index]) return;
  // Removing a branch shifts every following index. Keep each surviving
  // branch's own guard position instead of borrowing its former neighbor's.
  if (!filters.length && groupedScope.value && anyOf.length > 1) {
    emit('change', { ...conditions.value, anyOf: props.event.anyOf?.filter((_, slot) => slot !== index) });
    return;
  }
  if (filters.length) anyOf[index] = filters;
  else anyOf.splice(index, 1);
  apply({ ...conditions.value, anyOf: anyOf.length ? anyOf : undefined });
}

const templatesOpen = ref(false);
const hosted = useHostedWorkspace();
const templates = computed(() => {
  const trigger = props.event.trigger;
  const catalog = builtinConditionTemplatesFor(trigger);
  if (!hosted) return catalog;
  return [...catalog, ...hostedConditionTemplatesFor(trigger)]
    .filter(template => template.rows.every(row => isHostedEventField(trigger, row.path)));
});
const rawHotkey = computed(
  () =>
    props.event.trigger === 'hotkey.pressed' &&
    rawHotkeyInputHint(props.hotkeyStatus, requiresRawHotkeyInput(props.event.filters)) !== null,
);

</script>

<template>
  <BaseSection
    data-guide="event-editor-conditions"
    :title="t('automations.event.conditions')"
    :description="rawHotkey ? t('automations.event.rawHotkey') : undefined"
  >
    <template
      v-if="templates.length"
      #actions
    >
      <BaseIconButton
        :label="t('automations.conditions.templates')"
        size="sm"
        aria-haspopup="dialog"
        @click="templatesOpen = true"
      >
        <IconFile />
      </BaseIconButton>
    </template>
    <BaseAlert
      v-if="unsupportedFields?.length"
      inline
      compact
      :title="t('automations.conditions.unsupportedFields', { fields: unsupportedFields.join(', ') })"
    />
    <ConditionsEditor
      :filters="main"
      :match-mode="event.matchMode"
      @change="apply({ ...$event, anyOf: groups })"
      :trigger="event.trigger"
      :samples="samples"
      :gifts="gifts"
      :viewers="viewers"
    />
    <template v-if="groups?.length">
      <p class="event-editor__muted">{{ t('automations.event.groupsHint') }}</p>
      <div
        v-for="(group, index) in groups"
        :key="index"
        class="conditions__group"
        role="group"
        :aria-label="t('automations.event.group', { number: index + 1 })"
      >
        <span class="conditions__modelabel">{{ t('automations.event.group', { number: index + 1 }) }}</span>
        <ConditionsEditor
          group
          :limit="groupedScope ? MAX_EVENT_FILTERS - 1 : MAX_EVENT_FILTERS"
          :filters="group"
          :trigger="event.trigger"
          :samples="samples"
          :gifts="gifts"
          :viewers="viewers"
          @change="editGroup(index, $event.filters)"
        />
      </div>
    </template>
  </BaseSection>
  <ConditionTemplateDialog
    v-model:open="templatesOpen"
    :trigger="event.trigger"
    :event-id="event.id"
    :templates="templates"
    :samples="samples"
    :replaces-conditions="main.length > 0 || Boolean(groups?.some(group => group.length))"
    :gifts="gifts"
    :viewers="viewers"
    @apply="apply"
  />
</template>
