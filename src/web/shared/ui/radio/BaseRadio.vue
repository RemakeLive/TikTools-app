<script setup lang="ts" generic="T extends string | number">
import { Radio } from '@remakelive/ui';

defineOptions({ inheritAttrs: false });

defineProps<{
  value: T;
  disabled?: boolean;
}>();

const model = defineModel<T>();
</script>

<template>
  <Radio
    v-bind="$attrs"
    v-model="model"
    :value="value"
    :disabled="disabled"
  >
    <template v-if="$slots.default" #default>
      <slot />
    </template>
  </Radio>
</template>
