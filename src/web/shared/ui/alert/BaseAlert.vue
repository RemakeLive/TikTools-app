<script setup lang="ts">
import { Alert } from '@remakelive/ui';
import { designEnabled, useDesignProps } from '@/shared/composables/design-props.ts';

const props = withDefaults(
  defineProps<{
    tone?: 'error' | 'warning' | 'info' | 'ok';
    title: string;
    inline?: boolean;
    compact?: boolean;
  }>(),
  { tone: 'error', compact: false },
);

const visual = designEnabled ? useDesignProps(props, { title: 'text' }) : props;
</script>

<template>
  <Alert
    :class="{ 'base-alert--inline': inline }"
    :title="visual.title"
    :tone="tone"
    :compact="compact"
  >
    <template v-if="$slots.default" #default>
      <slot />
    </template>
  </Alert>
</template>
