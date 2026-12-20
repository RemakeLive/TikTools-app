<script setup lang="ts">
import { CollectionToolbar } from '@remakelive/ui';

const Controls = CollectionToolbar;
const props = defineProps<{ label: string; count?: string }>();
</script>

<template>
  <Controls v-bind="props">
    <template v-if="$slots.search" #search>
      <slot name="search" />
    </template>
    <template v-if="$slots.default" #default>
      <slot />
    </template>
    <template v-if="$slots.actions" #actions>
      <slot name="actions" />
    </template>
  </Controls>
</template>
