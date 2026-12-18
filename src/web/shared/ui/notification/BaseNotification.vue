<script setup lang="ts">
import { Notification } from '@remakelive/ui/advanced';

const props = withDefaults(defineProps<{
  message: string;
  tone?: 'error' | 'warning' | 'info' | 'ok';
  actionLabel?: string;
  actions?: { id: string; label: string }[];
}>(), { tone: 'info', actionLabel: undefined, actions: undefined });

const emit = defineEmits<{ action: [id: string]; dismiss: [] }>();
</script>

<template>
  <Notification v-bind="props" @action="emit('action', $event)" @dismiss="emit('dismiss')" />
</template>
