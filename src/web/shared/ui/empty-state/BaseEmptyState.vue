<script setup lang="ts">
import { designEnabled, useDesignProps } from '@/shared/lib/design-props.ts';
const props = defineProps<{
  title: string;
  description?: string;
}>();

const visual = designEnabled
  ? useDesignProps(props, { title: 'text', description: 'text' })
  : props;
</script>

<template>
  <div
    class="base-empty-state"
    role="status"
  >
    <span
      v-if="$slots.icon"
      class="base-empty-state__icon"
    ><slot name="icon" /></span>
    <p class="base-empty-state__title">
      {{ visual.title }}
    </p>
    <p
      v-if="visual.description"
      class="base-empty-state__description"
    >
      {{ visual.description }}
    </p>
    <slot />
  </div>
</template>
