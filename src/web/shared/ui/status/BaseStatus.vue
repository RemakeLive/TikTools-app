<script setup lang="ts">
import { Status } from '@remakelive/ui/advanced';
import { designEnabled, useDesignProps } from '@/shared/composables/design-props.ts';
import { type StatusTone } from './status-types.ts';

const props = withDefaults(defineProps<{ label: string; tone?: StatusTone }>(), { tone: 'neutral' });

const visual = designEnabled ? useDesignProps(props, { tone: ['neutral', 'info', 'success', 'warning', 'error'] }) : props;
</script>

<template>
  <Status :label="props.label" :tone="visual.tone" />
</template>
