<script setup lang="ts">
import { StatusBar } from '@remakelive/ui';
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { isConnectionBusy } from '@/entities/connection/lib/connection-status.ts';
import type { LiveConnection } from '@/entities/connection/model/live-connection-summary.ts';
import LiveConnectionSummary from '@/entities/connection/ui/LiveConnectionSummary.vue';
import ConnectionControls from '@/features/connection-controls/ui/ConnectionControls.vue';
import type { ConnectionStatus } from '@/types.ts';

const props = withDefaults(defineProps<{
  status: ConnectionStatus;
  creator: string;
  nativeAvailable?: boolean;
  relayProvider?: { id: string; name: string };
  providers?: readonly LiveConnection[];
  hideControls?: boolean;
  reconnectAttempt?: number | null;
  reconnectDelayMs?: number | null;
  maxReconnectAttempts?: number;
}>(), { providers: () => [], nativeAvailable: true });

const emit = defineEmits<{
  connect: [];
  disconnect: [];
  reconnect: [];
  'open-feed': [session: LiveConnection];
}>();

const { t } = useI18n();
const nativeActive = computed(() => props.status === 'connected' || isConnectionBusy(props.status));
const sessions = computed<readonly LiveConnection[]>(() => {
  if (!props.nativeAvailable && !nativeActive.value) return props.providers;
  return [{
    id: 'native',
    platform: props.relayProvider?.name ?? t('connections.live.title'),
    providerId: props.relayProvider?.id,
    channel: props.creator ? `@${props.creator.replace(/^@/, '')}` : '',
    status: props.status,
  }, ...props.providers];
});
</script>

<template>
  <StatusBar class="app-status-bar">
    <template #leading>
      <LiveConnectionSummary
        v-if="!hideControls || sessions.length > 1 || sessions.some(session => session.status === 'connected' || isConnectionBusy(session.status))"
        :sessions="sessions"
        :reconnect-attempt="reconnectAttempt"
        :reconnect-delay-ms="reconnectDelayMs"
        :max-reconnect-attempts="maxReconnectAttempts"
        @select="emit('open-feed', $event)"
      />
    </template>
    <slot />
    <ConnectionControls
      v-if="!hideControls && (nativeActive || (nativeAvailable && !providers.some(session => session.status === 'connected' || isConnectionBusy(session.status))))"
      :status="status"
      @connect="emit('connect')"
      @disconnect="emit('disconnect')"
      @reconnect="emit('reconnect')"
    />
  </StatusBar>
</template>
