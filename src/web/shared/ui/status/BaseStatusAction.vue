<script setup lang="ts">
import { StatusAction } from '@remakelive/ui/advanced';
import { designEnabled, useDesignProps } from '@/shared/composables/design-props.ts';
import type { StatusTone } from './status-types.ts';

const props = withDefaults(defineProps<{
  label: string;
  actionLabel: string;
  tone?: StatusTone;
  disabled?: boolean;
  detail?: string;
}>(), { tone: 'neutral', detail: '' });

const visual = designEnabled ? useDesignProps(props, { tone: ['neutral', 'info', 'success', 'warning', 'error'] }) : props;
const demo = typeof document !== 'undefined' && document.documentElement.hasAttribute('data-demo');
</script>

<template>
  <StatusAction
    class="base-status-action"
    v-bind="props"
    :tone="visual.tone"
    :spotlight="demo && Boolean(detail)"
  />
</template>
