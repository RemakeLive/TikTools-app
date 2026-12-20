<script setup lang="ts">
import { Dialog } from '@remakelive/ui/advanced';

const props = withDefaults(
  defineProps<{
    title: string;
    width?: number;
    closable?: boolean;
    /** Take over the viewport on phones; keep the normal width on desktop. */
    mobileFullscreen?: boolean;
  }>(),
  { width: 480, closable: true, mobileFullscreen: false },
);

const open = defineModel<boolean>('open', { default: false });
</script>

<template>
  <Dialog v-bind="props" v-model:open="open">
    <template v-if="$slots['header-actions']" #header-actions><slot name="header-actions" /></template>
    <template v-if="$slots.default" #default><slot /></template>
    <template v-if="$slots['footer-start']" #footer-start><slot name="footer-start" /></template>
    <template v-if="$slots.footer" #footer><slot name="footer" /></template>
  </Dialog>
</template>
