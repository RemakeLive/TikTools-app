<script setup lang="ts">
import { ContextMenu } from '@remakelive/ui/advanced';
import { type MenuAction, type MenuEntry } from './menu-types.ts';

const props = defineProps<{
  items: readonly MenuEntry[];
  disabled?: boolean;
}>();

const emit = defineEmits<{
  open: [event: MouseEvent | KeyboardEvent];
  select: [action: MenuAction];
}>();
</script>

<template>
  <ContextMenu v-bind="props" @open="emit('open', $event)" @select="emit('select', $event)">
    <template v-if="$slots.default" #default><slot /></template>
  </ContextMenu>
</template>
