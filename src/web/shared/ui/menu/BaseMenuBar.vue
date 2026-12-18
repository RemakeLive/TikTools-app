<script setup lang="ts">
import { MenuBar } from '@remakelive/ui/advanced';
import { type MenuAction, type MenuBarMenu } from './menu-types.ts';

const props = defineProps<{
  menus: readonly MenuBarMenu[];
}>();

const emit = defineEmits<{ select: [action: MenuAction] }>();
</script>

<template>
  <MenuBar v-bind="props" @select="emit('select', $event)" />
</template>
