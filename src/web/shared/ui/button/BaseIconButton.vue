<script setup lang="ts">
import { buttonAppearance, designEnabled, useDesignProps } from '@/shared/lib/design-props.ts';
import { vTooltip } from '@/shared/ui/tooltip/v-tooltip.ts';
import type { ControlSize } from '../types.ts';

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

const visual = designEnabled
  ? useDesignProps(props, buttonAppearance)
  : props;
</script>

<template>
  <button
    v-tooltip="hint ?? label"
    class="base-icon-button"
    :class="[`base-icon-button--${visual.variant}`, `base-icon-button--${visual.size}`]"
    type="button"
    :aria-label="label"
    :aria-description="hint"
    :disabled="disabled"
    :aria-pressed="pressed"
  >
    <slot />
  </button>
</template>
