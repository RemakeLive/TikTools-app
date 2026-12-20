<script setup lang="ts">
import { SpinBox } from '@remakelive/ui/advanced';
import { useTemplateRef } from 'vue';
import { type ControlSize } from '../types.ts';

defineOptions({ inheritAttrs: false });

const props = withDefaults(
  defineProps<{
    min?: number;
    max?: number;
    step?: number;
    precision?: number;
    suffix?: string;
    size?: ControlSize;
    /** Vertical arrows inside the field (default) or flat −/+ buttons at the trailing edge. */
    orientation?: 'vertical' | 'horizontal';
    disabled?: boolean;
    readonly?: boolean;
  }>(),
  { min: undefined, max: undefined, step: 1, precision: undefined, suffix: undefined, size: 'md', orientation: 'vertical' },
);

const model = defineModel<number>({ default: 0 });

const input = useTemplateRef('input');
defineExpose({ focus: () => input.value?.focus() });
</script>

<template>
  <SpinBox ref="input" v-bind="{ ...$attrs, ...props }" v-model="model">
    <template v-if="$slots.prefix" #prefix><slot name="prefix" /></template>
  </SpinBox>
</template>
