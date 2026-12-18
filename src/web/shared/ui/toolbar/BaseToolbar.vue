<script setup lang="ts">
import { Toolbar } from '@remakelive/ui';

const props = withDefaults(
  defineProps<{
    orientation?: 'horizontal' | 'vertical';
  }>(),
  { orientation: 'horizontal' },
);
</script>

<template>
  <Toolbar v-bind="props">
    <slot />
  </Toolbar>
</template>
