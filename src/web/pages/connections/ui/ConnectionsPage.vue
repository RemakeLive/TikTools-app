<script setup lang="ts">
import { computed, inject, ref, watch } from 'vue';
import { routerKey } from 'vue-router';
import type { LiveChannel } from '@/types.ts';
import { useConnectionStore } from '@/entities/connection/model/connection-store.ts';
import { useDiscoveryStore } from '@/entities/live-room/model/discovery-store.ts';
import LiveConnectPanel from '@/features/connect-live/ui/LiveConnectPanel.vue';
import LiveExplorerPanel from '@/features/explore-live-rooms/ui/LiveExplorerPanel.vue';
import { loadViewState } from '@/shared/lib/view-state.ts';
import { usePersistentViewState } from '@/shared/composables/use-persistent-view-state.ts';
import PluginServersPanel from '@/widgets/plugin-servers/ui/PluginServersPanel.vue';
import { TIKTOK_PROVIDER_ID, useProviderManager } from '@/entities/connection/model/provider-manager.ts';
import ProviderManagerPanel from './ProviderManagerPanel.vue';

defineProps<{ preferredProvider?: string }>();

const router = inject(routerKey, undefined);
const connection = useConnectionStore();
const providers = useProviderManager();
const options = computed(() => providers.connectionOptions(TIKTOK_PROVIDER_ID));
const tiktokConnectAvailable = computed(() => options.value.connect);
const tiktokDiscoveryAvailable = computed(() => providers.availableForTikTok('live.discovery'));
const tiktokControlsVisible = computed(() => tiktokConnectAvailable.value
  || connection.status === 'connected'
  || connection.status === 'connecting'
  || connection.status === 'retrying'
  || connection.monitorStatus?.enabled);
const showTikTok = computed(() => tiktokControlsVisible.value || tiktokDiscoveryAvailable.value);
const discovery = useDiscoveryStore();
const saved = loadViewState().connections;
const useCookie = ref(saved?.showCookie ?? Boolean(connection.cookie));
// Only one server is open at a time; the view state keeps the existing `openServers` shape.
const selectedServer = ref<string | null>(Object.entries(saved?.openServers ?? {}).find(([, open]) => open)?.[0] ?? null);
const autoConnectOption = ref(false);
const autoConnect = computed({
  get: () => Boolean(connection.monitorStatus?.enabled) || autoConnectOption.value,
  set: (value: boolean) => {
    autoConnectOption.value = value;
    if (!value && connection.monitorStatus?.enabled) void connection.stopMonitor();
  },
});
// The host can stop monitoring on its own (manual disconnect, shutdown). Keep
// the local intent in sync so the switch does not stay on with no monitor running.
watch(
  () => connection.monitorStatus?.enabled,
  (enabled, previous) => {
    if (enabled === false && previous === true) autoConnectOption.value = false;
  },
);

const openFeedAfterConnect = computed({
  get: () => connection.openFeedAfterConnect,
  set: (value: boolean) => connection.setOpenFeedAfterConnect(value),
});

const handle = computed({
  get: () => connection.uniqueId,
  set: (value: string) => connection.setUniqueId(value),
});

const cookie = computed({
  get: () => connection.cookie,
  set: (value: string) => connection.setCookie(value),
});

function openProviderFeed(provider: string, name: string, room?: string): void {
  if (router?.currentRoute.value.name === 'connections') {
    void router.push({ name: 'feed', query: { provider, name, room } });
  }
}

function syncProvider(id: string): void {
  const route = router?.currentRoute.value;
  if (route?.name === 'connections' && route.query.provider !== id) {
    void router?.replace({ query: { ...route.query, provider: id } });
  }
}

function connectRoom(room: LiveChannel): void {
  if (discovery.isStale()) {
    discovery.markStale();
    discovery.refresh();
    return;
  }
  connection.handleConnectRoom(room.uniqueId, room.roomId);
}

function connect(): void {
  const sessionCookie = options.value.authentication && useCookie.value ? connection.cookie : '';
  if (options.value.autoConnect && autoConnect.value) {
    const target = connection.prepareMonitoredConnection();
    if (target) void connection.startMonitor(target, sessionCookie);
    return;
  }
  connection.handleConnect(undefined, undefined, sessionCookie);
}

function selectRecent(username: string): void {
  connection.setUniqueId(username);
  connect();
}

usePersistentViewState('connections', () => ({
  showCookie: useCookie.value,
  openServers: selectedServer.value ? { [selectedServer.value]: true } : {},
}), [useCookie, selectedServer]);
</script>

<template>
  <div
    class="connections-page flex min-h-0 min-w-0 flex-1 flex-col gap-[var(--space-4)] overflow-y-auto p-[var(--space-4)]"
    data-guide-scope="connections"
  >
    <ProviderManagerPanel
      :manager="providers"
      :preferred-provider="preferredProvider"
      :keep-tiktok="showTikTok"
      :has-controls="tiktokControlsVisible"
      @select-platform="syncProvider"
      @open-feed="openProviderFeed"
    >
      <template #default="{ packageError, platform }">
        <LiveConnectPanel
          v-model:handle="handle"
          v-model:cookie="cookie"
          v-model:use-cookie="useCookie"
          v-model:auto-connect="autoConnect"
          v-model:open-feed-after-connect="openFeedAfterConnect"
          data-guide="connection-form"
          class="connections-page__live"
          :package-error="packageError"
          :platform="platform"
          :options="options"
          :status="connection.status"
          :monitor-enabled="connection.monitorStatus?.enabled"
          :monitor-phase="connection.monitorStatus?.phase"
          :monitor-busy="connection.monitorBusy"
          :monitor-error="connection.monitorError || connection.monitorStatus?.lastError || ''"
          :recents="connection.recents"
          :error="connection.error"
          :reconnect-attempt="connection.reconnectAttempt"
          :reconnect-delay-ms="connection.reconnectDelayMs"
          :max-reconnect-attempts="connection.maxReconnectAttempts"
          @stop-monitor="autoConnect = false"
          @connect="connect"
          @disconnect="connection.handleDisconnect()"
          @reconnect="connection.handleReconnect()"
          @select-recent="selectRecent"
        />
      </template>
      <template v-if="tiktokDiscoveryAvailable" #discover>
        <LiveExplorerPanel
          data-guide="connection-explorer"
          class="connections-page__explorer"
          :current-creator="connection.activeCreator"
          @connect="connectRoom"
        />
      </template>
    </ProviderManagerPanel>
    <PluginServersPanel
      v-model:selected="selectedServer"
      data-guide="connection-plugins"
      class="connections-page__servers min-w-0 shrink-0"
    />
  </div>
</template>
