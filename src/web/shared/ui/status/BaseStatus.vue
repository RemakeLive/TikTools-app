<script setup lang="ts">
import { designEnabled, useDesignProps } from '@/shared/lib/design-props.ts';
import type { StatusTone } from './status-types.ts';
const props = withDefaults(defineProps<{ label: string; tone?: StatusTone }>(), { tone: 'neutral' });

const visual = designEnabled
  ? useDesignProps(props, { tone: ['neutral', 'info', 'success', 'warning', 'error'] })
  : props;
</script>
<template>
  <span
    class="base-status"
    :class="`base-status--${visual.tone}`"
  >
    <span
      class="base-status__mark"
      aria-hidden="true"
    ></span>
    <span class="base-status__label">{{ label }}</span>
  </span>
</template>
