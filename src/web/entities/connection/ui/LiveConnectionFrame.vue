<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import type { ConnectionStatus } from '@/types.ts';
import BasePanel from '@/shared/ui/panel/BasePanel.vue';
import ConnectionIndicator from './ConnectionIndicator.vue';

defineProps<{
  status?: ConnectionStatus;
  label?: string;
  reconnectAttempt?: number | null;
  reconnectDelayMs?: number | null;
  maxReconnectAttempts?: number;
}>();

const { t } = useI18n();
</script>

<template>
  <BasePanel :title="t('providers.connection')">
    <template v-if="status || $slots.tools || $slots.status" #actions>
      <slot name="tools" />
      <slot name="status">
        <ConnectionIndicator
          v-if="status"
          :status="status"
          :label="label"
          :reconnect-attempt="reconnectAttempt"
          :reconnect-delay-ms="reconnectDelayMs"
          :max-reconnect-attempts="maxReconnectAttempts"
        />
      </slot>
    </template>
    <slot />
    <template v-if="$slots.footer" #footer>
      <div class="flex min-w-0 flex-1 flex-wrap justify-end gap-[var(--space-2)]">
        <slot name="footer" />
      </div>
    </template>
  </BasePanel>
</template>
