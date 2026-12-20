<script setup lang="ts" generic="T extends string | number">
import { ComboBox } from '@remakelive/ui';
import { useTemplateRef } from 'vue';
import type { ControlSize, SelectOption } from '../types.ts';

defineOptions({ inheritAttrs: false });

const props = withDefaults(
  defineProps<{
    options: readonly SelectOption<T>[];
    placeholder?: string;
    size?: ControlSize;
    disabled?: boolean;
  }>(),
  { placeholder: '', size: 'md' },
);

const model = defineModel<T>();
const trigger = useTemplateRef<{ focus: () => void }>('trigger');

defineExpose({ focus: () => trigger.value?.focus() });
</script>

<template>
  <ComboBox
    ref="trigger"
    v-bind="$attrs"
    v-model="model"
    :options="props.options"
    :placeholder="props.placeholder"
    :size="props.size"
    :disabled="props.disabled"
    popup-class="popup-list"
  >
    <template v-if="$slots.prefix" #prefix>
      <slot name="prefix" />
    </template>
  </ComboBox>
</template>
