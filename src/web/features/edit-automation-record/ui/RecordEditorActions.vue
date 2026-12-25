<script setup lang="ts">
import { useAutomationText } from '@/entities/automation/model/use-automation-text.ts';
import { EditorActions } from '@remakelive/ui';

/**
 * The header buttons every automation record editor (event, action) shares: compare with the host copy, then
 * whatever the editor adds in the default slot (test / run), a divider, and discard, save and delete.
 */
const props = defineProps<{
  busy: boolean;
  changed: boolean;
  isNew: boolean;
  canSave: boolean;
  saveBlocked: boolean;
  compareBlocked?: boolean;
}>();
const emit = defineEmits<{ compare: []; discard: []; save: []; delete: [] }>();
const { t } = useAutomationText();
</script>

<template>
  <EditorActions
    v-bind="props"
    :labels="{
      compare: t('automations.conflict.compare'),
      discard: t('automations.editor.discard'),
      save: t('automations.editor.save'),
      delete: t('automations.editor.delete'),
    }"
    @compare="emit('compare')"
    @discard="emit('discard')"
    @save="emit('save')"
    @delete="emit('delete')"
  >
    <slot />
  </EditorActions>
</template>
