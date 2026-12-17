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
  <section class="base-section">
    <header class="base-section__header">
      <h3 class="base-section__title">
        {{ visual.title }}
      </h3>
      <span
        v-if="$slots.actions"
        class="base-section__actions"
      >
        <slot name="actions" />
      </span>
    </header>
    <div class="base-section__body">
      <p
        v-if="visual.description"
        class="base-section__description"
      >
        {{ visual.description }}
      </p>
      <slot />
    </div>
  </section>
</template>
