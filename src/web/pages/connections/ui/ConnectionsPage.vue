<script setup lang="ts">
import { computed, inject, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { routerKey } from 'vue-router';
import type { LiveChannel } from '@/types.ts';
import { useConnectionStore } from '@/entities/connection/model/connection-store.ts';
import ConnectionIndicator from '@/entities/connection/ui/ConnectionIndicator.vue';
import LiveConnectPanel from '@/features/connect-live/ui/LiveConnectPanel.vue';
import LiveExplorerPanel from '@/features/explore-live-rooms/ui/LiveExplorerPanel.vue';
import { loadViewState } from '@/shared/lib/view-state.ts';
import { usePersistentViewState } from '@/shared/composables/use-persistent-view-state.ts';
import { useHostedWorkspace } from '@/shared/model/hosted-workspace.ts';
import BaseSegmented from '@/shared/ui/segmented/BaseSegmented.vue';
import BaseSwitch from '@/shared/ui/switch/BaseSwitch.vue';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import BaseConfirmDialog from '@/shared/ui/dialog/BaseConfirmDialog.vue';
import WebResourceLink from '@/web-app/WebResourceLink.vue';
import PluginServersPanel from '@/widgets/plugin-servers/ui/PluginServersPanel.vue';
import { TIKTOK_PROVIDER_ID, useProviderManager } from '@/entities/connection/model/provider-manager.ts';
import ProviderManagerPanel from './ProviderManagerPanel.vue';

defineProps<{ preferredProvider?: string }>();

const router = inject(routerKey, undefined);
const hosted = useHostedWorkspace();
const { t } = useI18n();
const isKick = computed(() => hosted?.platform.value === 'kick');
const webPlatforms = [{ value: 'tiktok', label: 'TikTok LIVE' }, { value: 'kick', label: 'Kick' }] as const;
const confirmRevoke = ref(false);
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
const saved = loadViewState().connections;
watch(() => options.value.authentication, (authentication) => {
  if (!authentication) connection.useCookie = false;
}, { immediate: true, flush: 'sync' });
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

const handle = hosted?.handle ?? computed({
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
  if (hosted) {
    if (hosted.busy.value || hosted.connected.value) return;
    handle.value = room.uniqueId;
    void hosted.connect();
    return;
  }
  connection.handleConnectRoom(room.uniqueId, room.roomId);
}

function connect(): void {
  if (hosted) {
    void hosted.connect();
    return;
  }
  if (options.value.autoConnect && autoConnect.value) {
    const target = connection.prepareMonitoredConnection();
    if (target) void connection.startMonitor(target, connection.sessionCookie);
    return;
  }
  connection.handleConnect();
}

function reconnect(): void {
  if (!hosted) return connection.handleReconnect();
  hosted.disconnect();
  void hosted.connect();
}

function selectRecent(username: string): void {
  connection.setUniqueId(username);
  connect();
}

usePersistentViewState('connections', () => ({
  openServers: selectedServer.value ? { [selectedServer.value]: true } : {},
}), [selectedServer]);
</script>

<template>
  <div
    class="connections-page flex min-h-0 min-w-0 flex-1 flex-col gap-[var(--space-4)] overflow-y-auto p-[var(--space-4)]"
    :class="{ 'connections-page--hosted': hosted }"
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
          v-model:use-cookie="connection.useCookie"
          :cookie-available="connection.cookieAvailable"
          v-model:auto-connect="autoConnect"
          v-model:open-feed-after-connect="openFeedAfterConnect"
          data-guide="connection-form"
          class="connections-page__live"
          :class="{ 'web-live': hosted }"
          :package-error="packageError"
          :platform="hosted ? undefined : platform"
          :options="options"
          :status="hosted?.busy.value ? 'connecting' : connection.status"
          :monitor-enabled="connection.monitorStatus?.enabled"
          :monitor-phase="connection.monitorStatus?.phase"
          :monitor-busy="connection.monitorBusy"
          :monitor-error="connection.monitorError || connection.monitorStatus?.lastError || ''"
          :recents="hosted ? undefined : connection.recents"
          :allow-empty-handle="Boolean(hosted && isKick)"
          :handle-max-length="isKick ? 26 : hosted ? 25 : undefined"
          :error="connection.error"
          :reconnect-attempt="connection.reconnectAttempt"
          :reconnect-delay-ms="connection.reconnectDelayMs"
          :max-reconnect-attempts="connection.maxReconnectAttempts"
          @stop-monitor="autoConnect = false"
          @connect="connect"
          @disconnect="hosted ? hosted.disconnect() : connection.handleDisconnect()"
          @reconnect="reconnect"
          @select-recent="selectRecent"
        >
          <template v-if="hosted" #platform>
            <BaseSegmented
              v-model="hosted.platform.value"
              :options="webPlatforms"
              :disabled="hosted.busy.value || hosted.connected.value"
              :aria-label="t('providers.connection')"
            />
          </template>
          <template v-if="hosted && isKick && hosted.connected.value && !hosted.busy.value" #status>
            <ConnectionIndicator status="connected" :label="hosted.copy.value.kickConnected" />
          </template>
          <template v-else-if="hosted && !hosted.connected.value && !hosted.busy.value" #status>
            <ConnectionIndicator data-live-empty="true" status="idle" :label="hosted.copy.value.liveEmpty" />
          </template>
          <template v-if="hosted && isKick && (hosted.kick.channel.value || (!hosted.connected.value && !hosted.busy.value))" #hint>
            <div class="kick-access">
              <span v-if="!hosted.kick.channel.value" class="kick-access__hint">{{ hosted.copy.value.kickGuest }}</span>
              <BaseSwitch
                v-if="hosted.kick.channel.value"
                v-model="hosted.kick.autoConnect.value"
                :disabled="hosted.busy.value || handle.trim().replace(/^@/, '').toLowerCase() !== hosted.kick.channel.value"
              >{{ hosted.copy.value.kickResume }}</BaseSwitch>
              <template v-if="!hosted.busy.value && !hosted.connected.value">
                <div v-if="hosted.kick.channel.value" class="kick-access__actions">
                  <BaseButton size="sm" @click="handle = hosted.kick.channel.value">
                    {{ hosted.copy.value.kickLinked }} · @{{ hosted.kick.channel.value }}
                  </BaseButton>
                  <BaseButton variant="ghost" size="sm" @click="confirmRevoke = true">
                    {{ hosted.copy.value.kickRevoke }}
                  </BaseButton>
                </div>
                <BaseButton v-else variant="ghost" size="sm" @click="hosted.kick.change('grant')">
                  {{ hosted.copy.value.kickAuthorize }}
                </BaseButton>
              </template>
            </div>
          </template>
          <template v-else-if="hosted && hosted.status.value === hosted.copy.value.platformSession" #hint>
            <WebResourceLink resource="download">
              {{ hosted.copy.value.downloadDesktop }}
            </WebResourceLink>
          </template>
        </LiveConnectPanel>
      </template>
      <template v-if="tiktokDiscoveryAvailable" #discover>
        <LiveExplorerPanel
          :key="hosted?.platform.value"
          data-guide="connection-explorer"
          class="connections-page__explorer"
          :current-creator="connection.activeCreator"
          @connect="connectRoom"
        />
      </template>
    </ProviderManagerPanel>
    <BaseConfirmDialog
      v-if="hosted && isKick"
      v-model:open="hosted.kick.prompt.value"
      :title="hosted.copy.value.kickAuthorize"
      :message="hosted.copy.value.kickConsent"
      :confirm-label="hosted.copy.value.kickContinue"
      @confirm="hosted.kick.change('grant')"
    />
    <BaseConfirmDialog
      v-if="hosted && isKick"
      v-model:open="confirmRevoke"
      :title="hosted.copy.value.kickRevoke"
      :message="hosted.copy.value.kickRevokeHint"
      :confirm-label="hosted.copy.value.kickRevoke"
      danger
      @confirm="hosted.kick.change('revoke')"
    />
    <PluginServersPanel
      v-if="!hosted"
      v-model:selected="selectedServer"
      data-guide="connection-plugins"
      class="connections-page__servers min-w-0 shrink-0"
    />
  </div>
</template>
