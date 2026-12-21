<script setup lang="ts">
import { IconButton } from '@remakelive/ui/advanced';
import { buttonAppearance, designEnabled, useDesignProps } from '@/shared/composables/design-props.ts';
import { type ControlSize } from '../types.ts';

const props = withDefaults(
  defineProps<{
    label: string;
    /** Longer explanation shown as the tooltip (and described to assistive tech) instead of the label. */
    hint?: string;
    variant?: 'default' | 'ghost' | 'primary' | 'danger';
    size?: ControlSize;
    disabled?: boolean;
    pressed?: boolean;
  }>(),
  { variant: 'ghost', size: 'md', hint: undefined, pressed: undefined },
);

const visual = designEnabled ? useDesignProps(props, buttonAppearance) : props;
</script>

<template>
  <IconButton :label="props.label" :hint="props.hint" :variant="visual.variant" :size="visual.size" :disabled="props.disabled" :pressed="props.pressed">
    <template v-if="$slots.default" #default><slot /></template>
  </IconButton>
</template>
