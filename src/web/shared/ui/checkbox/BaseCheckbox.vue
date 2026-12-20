<script setup lang="ts">
import { Checkbox } from '@remakelive/ui';

defineOptions({ inheritAttrs: false });

const props = defineProps<{
  disabled?: boolean;
  indeterminate?: boolean;
}>();

const model = defineModel<boolean>({ default: false });
</script>

<template>
  <Checkbox v-bind="{ ...$attrs, ...props }" v-model="model">
    <template v-if="$slots.default" #default>
      <slot />
    </template>
  </Checkbox>
</template>
