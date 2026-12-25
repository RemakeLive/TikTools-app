<script setup lang="ts">
import { ConnectionStatus } from '@remakelive/ui';
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { connectionStatusLabel, connectionTone } from '../lib/connection-status.ts';

const props = defineProps<{
  status: import('@/types.ts').ConnectionStatus;
  label?: string;
  reconnectAttempt?: number | null;
  reconnectDelayMs?: number | null;
  maxReconnectAttempts?: number;
}>();

const { t } = useI18n();
const tone = computed(() => connectionTone(props.status));
const label = computed(() => {
  if (props.label) return props.label;
  const { key, params } = connectionStatusLabel(props.status, props.reconnectAttempt, props.maxReconnectAttempts, props.reconnectDelayMs);
  return t(key, params ?? {});
});
</script>

<template>
  <ConnectionStatus
    :tone="tone"
    :label="label"
  />
</template>
