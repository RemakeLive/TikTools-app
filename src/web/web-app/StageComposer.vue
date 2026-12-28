<script setup lang="ts">
import { nextTick, useTemplateRef } from 'vue';
import { messageLimit } from '@tiktools/stage-alerts';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import BaseSegmented from '@/shared/ui/segmented/BaseSegmented.vue';
import BaseTextField from '@/shared/ui/text-field/BaseTextField.vue';
import IconCloudCheck from '@/shared/ui/icon/icons/IconCloudCheck.vue';
import type { SelectOption } from '@/shared/ui/types.ts';
import type { StageCopy } from './stage-copy.ts';
import type { Trigger } from './stage-live.ts';

defineProps<{
  text: StageCopy;
  choices: SelectOption<Trigger>[];
  variables: string[];
  busy: boolean;
  invalid: boolean;
  canSave: boolean;
}>();
defineEmits<{ save: [] }>();
const trigger = defineModel<Trigger>('trigger', { required: true });
const message = defineModel<string>('message', { required: true });
const field = useTemplateRef('field');

async function insert(variable: string) {
  const input = field.value?.querySelector('input');
  if (!input) return;
  input.focus();
  const start = input.selectionStart ?? message.value.length;
  const end = input.selectionEnd ?? start;
  if (message.value.length - (end - start) + variable.length > messageLimit) return;
  message.value = message.value.slice(0, start) + variable + message.value.slice(end);
  await nextTick();
  input.setSelectionRange(start + variable.length, start + variable.length);
}
</script>

<template>
  <div class="web-stage__composer" data-guide="stage-message">
    <BaseSegmented v-model="trigger" :options="choices" :disabled="busy" />
    <label ref="field" class="web-field">
      {{ text.alertMessage }}
      <BaseTextField
        v-model="message" :maxlength="messageLimit" :aria-label="text.alertMessage"
        :invalid="invalid" :disabled="busy"
      />
    </label>
    <div class="web-stage__variables">
      <span>{{ text.insert }}</span>
      <BaseButton
        v-for="variable in variables" :key="variable" variant="ghost" size="sm"
        :aria-label="text.insert + ' ' + variable" :disabled="busy" @click="insert(variable)"
      >{{ variable }}</BaseButton>
    </div>
    <BaseButton :disabled="busy || !canSave" @click="$emit('save')">
      <template #icon><IconCloudCheck /></template>
      {{ text.saveOverlay }}
    </BaseButton>
  </div>
</template>
