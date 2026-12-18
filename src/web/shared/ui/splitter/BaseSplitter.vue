<script setup lang="ts">
import { Splitter } from '@remakelive/ui';

const props = withDefaults(
  defineProps<{
    orientation?: 'horizontal' | 'vertical';
    min?: number;
    max?: number;
    step?: number;
    sized?: 'start' | 'end';
    handleLabel?: string;
  }>(),
  { orientation: 'horizontal', min: 80, max: Infinity, step: 16, sized: 'start' },
);

const size = defineModel<number>('size', { default: 240 });
</script>

<template>
  <Splitter v-bind="props" v-model:size="size">
    <template v-if="$slots.start" #start>
      <slot name="start" />
    </template>
    <template v-if="$slots.end" #end>
      <slot name="end" />
    </template>
  </Splitter>
</template>
