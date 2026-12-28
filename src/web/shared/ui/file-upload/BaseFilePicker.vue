<script setup lang="ts">
import { useTemplateRef } from 'vue';
import BaseButton from '../button/BaseButton.vue';

defineProps<{ label: string; accept?: string; multiple?: boolean; disabled?: boolean }>();
const emit = defineEmits<{ select: [files: File[]] }>();
const input = useTemplateRef('input');

// Pass File handles to the owner without eagerly reading large binary inputs.
function select() {
  const element = input.value;
  if (!element?.files?.length) return;
  const files = Array.from(element.files);
  element.value = '';
  emit('select', files);
}
</script>

<template>
  <BaseButton :disabled="disabled" @click="input?.click()">
    <template #icon><slot name="icon" /></template>
    {{ label }}
  </BaseButton>
  <input
    ref="input" type="file" hidden tabindex="-1" :accept="accept" :multiple="multiple"
    :disabled="disabled" :aria-label="label" @change="select"
  >
</template>
