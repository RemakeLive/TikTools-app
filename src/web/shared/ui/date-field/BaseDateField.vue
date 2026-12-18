<script setup lang="ts">
import { DateField } from '@remakelive/ui';
import type { ControlSize } from '../types.ts';

const props = withDefaults(
  defineProps<{
    type?: 'date' | 'time' | 'datetime-local';
    min?: string;
    max?: string;
    size?: ControlSize;
    disabled?: boolean;
  }>(),
  { type: 'date', min: undefined, max: undefined, size: 'md' },
);

const model = defineModel<string>({ default: '' });
</script>

<template>
  <DateField v-bind="props" v-model="model" />
</template>
