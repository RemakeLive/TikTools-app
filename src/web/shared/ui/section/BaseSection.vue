<script setup lang="ts">
import { Section } from '@remakelive/ui';
import { designEnabled, useDesignProps } from '@/shared/composables/design-props.ts';

const props = defineProps<{
  title: string;
  description?: string;
}>();

const visual = designEnabled
  ? useDesignProps(props, { title: 'text', description: 'text' })
  : props;
</script>

<template>
  <Section :title="visual.title" :description="visual.description">
    <template v-if="$slots.actions" #actions>
      <slot name="actions" />
    </template>
    <slot />
  </Section>
</template>
