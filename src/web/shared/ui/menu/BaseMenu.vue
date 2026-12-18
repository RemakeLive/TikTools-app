<script setup lang="ts">
import { Menu } from '@remakelive/ui/advanced';
import { type AnchorTarget, type Placement } from '@/shared/lib/anchored-position.ts';
import { type MenuAction, type MenuEntry } from './menu-types.ts';

const props = withDefaults(
  defineProps<{
    items: readonly MenuEntry[];
    anchor: AnchorTarget | null;
    placement?: Placement;
    focusFirst?: boolean;
  }>(),
  { placement: 'bottom-start' },
);

const emit = defineEmits<{ select: [action: MenuAction]; navigate: [direction: 1 | -1] }>();

const open = defineModel<boolean>('open', { default: false });
</script>

<template>
  <Menu v-bind="props" v-model:open="open" @select="emit('select', $event)" @navigate="emit('navigate', $event)" />
</template>
