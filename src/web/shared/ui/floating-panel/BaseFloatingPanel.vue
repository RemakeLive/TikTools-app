<script setup lang="ts">
import { FloatingPanel } from '@remakelive/ui/advanced';

const props = withDefaults(defineProps<{
  title: string;
  moveLabel: string;
  closeLabel: string;
  minimizeLabel: string;
  restoreLabel: string;
  resetLabel: string;
  width?: number;
  activationKey?: number;
}>(), { width: 620, activationKey: 0 });

const emit = defineEmits<{ viewportChange: [width: number] }>();

const open = defineModel<boolean>('open', { default: false });
</script>

<template>
  <FloatingPanel v-bind="props" v-model:open="open" @viewport-change="emit('viewportChange', $event)">
    <template v-if="$slots.default" #default="{ minimized }"><slot :minimized="minimized" /></template>
  </FloatingPanel>
</template>
