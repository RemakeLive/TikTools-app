<script setup lang="ts">
import { buttonAppearance, designEnabled, useDesignProps } from '@/shared/lib/design-props.ts';
import type { ControlSize } from '../types.ts';

const props = withDefaults(
  defineProps<{
    variant?: 'default' | 'primary' | 'danger' | 'ghost';
    size?: ControlSize;
    type?: 'button' | 'submit' | 'reset';
    block?: boolean;
    disabled?: boolean;
    pressed?: boolean;
  }>(),
  { variant: 'default', size: 'md', type: 'button', pressed: undefined },
);

const visual = designEnabled
  ? useDesignProps(props, { ...buttonAppearance, block: 'switch' })
  : props;
</script>

<template>
  <button
    class="base-button"
    :class="[`base-button--${visual.variant}`, `base-button--${visual.size}`, { 'base-button--block': visual.block }]"
    :type="type"
    :disabled="disabled"
    :aria-pressed="pressed"
  >
    <slot name="icon" />
    <span
      v-if="$slots.default"
      class="base-button__label"
    ><slot /></span>
  </button>
</template>
