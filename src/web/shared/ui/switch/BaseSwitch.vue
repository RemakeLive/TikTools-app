<script setup lang="ts">
import { Switch } from '@remakelive/ui';

defineOptions({ inheritAttrs: false });
const props = defineProps<{ disabled?: boolean }>();
const model = defineModel<boolean>({ default: false });
</script>

<template>
  <Switch v-bind="{ ...$attrs, ...props }" v-model="model">
    <template v-if="$slots.default" #default>
      <slot />
    </template>
  </Switch>
</template>
