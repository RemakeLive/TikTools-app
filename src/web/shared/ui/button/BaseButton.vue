<script setup lang="ts">
import { Button } from '@remakelive/ui';
import { buttonAppearance, designEnabled, useDesignProps } from '@/shared/composables/design-props.ts';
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
  <Button
    :variant="visual.variant"
    :size="visual.size"
    :block="visual.block"
    :type="type"
    :disabled="disabled"
    :pressed="pressed"
  >
    <template v-if="$slots.icon" #icon>
      <slot name="icon" />
    </template>
    <template v-if="$slots.default" #default>
      <slot />
    </template>
  </Button>
</template>
