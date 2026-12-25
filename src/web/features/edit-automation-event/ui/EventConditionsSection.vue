<script setup lang="ts">
import { computed, ref } from 'vue';
import { builtinConditionTemplatesFor } from '@automation/behavior/builtin-condition-templates.ts';
import type { ConditionMatchMode, LiveEvent } from '@automation/behavior/types.ts';
import type { HotkeyStatusData } from '@shared/messages.ts';
import { rawHotkeyInputHint, requiresRawHotkeyInput } from '@/entities/automation/lib/hotkey-status.ts';
import { useAutomationText } from '@/entities/automation/model/use-automation-text.ts';
import BaseIconButton from '@/shared/ui/button/BaseIconButton.vue';
import IconFile from '@/shared/ui/icon/icons/IconFile.vue';
import type { SearchOption } from '@/shared/ui/search-select/search-option.ts';
import BaseSection from '@/shared/ui/section/BaseSection.vue';
import ConditionsEditor from './ConditionsEditor.vue';
import ConditionTemplateDialog from './ConditionTemplateDialog.vue';
const props = defineProps<{
  event: LiveEvent;
  samples?: readonly unknown[];
  gifts: readonly SearchOption[];
  viewers: readonly SearchOption[];
  hotkeyStatus?: HotkeyStatusData | null;
}>();
const emit = defineEmits<{
  change: [patch: { filters: LiveEvent['filters']; anyOf?: LiveEvent['anyOf']; matchMode?: ConditionMatchMode }];
}>();
const { t } = useAutomationText();
const templatesOpen = ref(false);
const templates = computed(() => builtinConditionTemplatesFor(props.event.trigger));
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
    <ConditionsEditor
      :filters="event.filters"
      :any-of="event.anyOf"
      :match-mode="event.matchMode"
      @change="emit('change', $event)"
      :trigger="event.trigger"
      :samples="samples"
      :gifts="gifts"
      :viewers="viewers"
    />
  </BaseSection>
  <ConditionTemplateDialog
    v-model:open="templatesOpen"
    :trigger="event.trigger"
    :event-id="event.id"
    :templates="templates"
    :gifts="gifts"
    :viewers="viewers"
    @apply="emit('change', $event)"
  />
</template>
