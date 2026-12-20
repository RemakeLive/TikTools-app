<script setup lang="ts">
import { CompactSelect } from '@remakelive/ui';

const props = defineProps<{
  modelValue: string;
  options: readonly { value: string; label: string; short?: string }[];
  ariaLabel: string;
  title?: string;
  testId?: string;
}>();
const emit = defineEmits<{ 'update:modelValue': [value: string] }>();
</script>

<template>
  <CompactSelect v-bind="props" @update:model-value="emit('update:modelValue', $event)" />
</template>
