<script setup lang="ts">
import { Slider } from '@remakelive/ui';

const props = withDefaults(
  defineProps<{
    min?: number;
    max?: number;
    step?: number;
    disabled?: boolean;
  }>(),
  { min: 0, max: 100, step: 1 },
);

const model = defineModel<number>({ default: 0 });
</script>

<template>
  <Slider v-bind="props" v-model="model" />
</template>
