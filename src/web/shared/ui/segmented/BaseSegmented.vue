<script setup lang="ts" generic="T extends string | number">
import { Segmented } from '@remakelive/ui/advanced';
import { designEnabled, useDesignProps } from '@/shared/composables/design-props.ts';
import { type ControlSize, type SelectOption } from '../types.ts';

const props = withDefaults(
  defineProps<{
    options: readonly SelectOption<T>[];
    size?: ControlSize;
    disabled?: boolean;
  }>(),
  { size: 'md' },
);

const model = defineModel<T>({ required: true });

const visual = designEnabled ? useDesignProps(props, { size: ['sm', 'md'] }) : props;
</script>

<template>
  <Segmented :options="props.options" :size="visual.size" :disabled="props.disabled" v-model="model" />
</template>
