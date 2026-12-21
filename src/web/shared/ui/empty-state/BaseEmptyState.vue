<script setup lang="ts">
import { EmptyState } from '@remakelive/ui';
import { designEnabled, useDesignProps } from '@/shared/composables/design-props.ts';
const props = defineProps<{
  title: string;
  inline?: boolean;
  description?: string;
}>();

const visual = designEnabled
  ? useDesignProps(props, { title: 'text', description: 'text' })
  : props;
</script>

<template>
  <EmptyState
    :class="{ 'base-empty-state--inline': inline }"
    :title="visual.title"
    :description="visual.description"
  >
    <template v-if="$slots.icon" #icon>
      <slot name="icon" />
    </template>
    <template v-if="$slots.default" #default>
      <slot />
    </template>
  </EmptyState>
</template>
