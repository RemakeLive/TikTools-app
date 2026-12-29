<script setup lang="ts">
import { NATIVE_MANAGER_ORIGINS } from '@remakelive/manager/contract/v1';
import { WorkspaceLayout } from '@remakelive/ui';
import { useDiagnostics } from '../model/use-diagnostics.ts';
import { diagnosticLog, diagnosticView } from '@/shared/diagnostics/log.ts';
import { useDiagnosticNavigation } from '@/shared/diagnostics/navigation.ts';
import { storeToRefs } from 'pinia';
import { computed, defineAsyncComponent, ref, useTemplateRef, watch } from 'vue';

// The panel and its code load only when Diagnostics is opened; closing unmounts it but never clears the log.
const DiagnosticsPanel = defineAsyncComponent(() => import('@/shared/diagnostics/DiagnosticsPanel.vue'));
const packagedManager = import.meta.env.VITE_TIKTOOLS_MANAGER_NATIVE === '1' &&
  window.origin === NATIVE_MANAGER_ORIGINS.parent && window.__tiktoolsManagerAvailable === true;
const managerUrl = packagedManager
  ? `${NATIVE_MANAGER_ORIGINS.frame}/index.html`
  : import.meta.env.VITE_TIKTOOLS_MANAGER_FRAME;
// Loopback cookies are keyed by host, independent of port. Keep the preview
// on localhost and its pinned Manager package on 127.0.0.1.
const managerAvailable = managerUrl && (!managerUrl.startsWith('http://') || window.location.hostname === 'localhost');
const ManagerEntry = managerAvailable ? defineAsyncComponent(() => import('@/features/shared-manager/ui/ManagerEntry.vue')) : null;
const diagnosticsOpen = computed(() => diagnosticView.open.value);
// Keep the guard inline so Vite drops the dynamic import before it emits chunks.
const DesignDevtools = import.meta.env.DEV && import.meta.env.MODE !== 'production'
  ? defineAsyncComponent(() => import('../design-devtools/DesignDevtools.vue'))
  : null;
import { useI18n } from 'vue-i18n';
import type { Locale } from '@/shared/i18n/i18n.ts';
import { useControlClient } from '@/shared/api/use-control-client.ts';
import { provideGuideTaskState } from '@/features/guided-help/model/guide-task-state.ts';
import { loadResolutionPreference } from '@/features/review-shared/model/resolution-preference.ts';
import { useAutomationStore } from '@/entities/automation/model/automation-store.ts';
import type { LiveConnection } from '@/entities/connection/model/live-connection-summary.ts';
import { provideProviderManager, providerDisplayName, providerSessionStatus, TIKTOK_PROVIDER_ID } from '@/entities/connection/model/provider-manager.ts';
import { useConnectionStore } from '@/entities/connection/model/connection-store.ts';
import { useLocaleStore } from '@/shared/i18n/locale-store.ts';
import { useNavigationStore } from '@/shared/model/navigation-store.ts';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import IconRefresh from '@/shared/ui/icon/icons/IconRefresh.vue';
import OwnerLibraryReview from '@/features/recover-owner-library/ui/OwnerLibraryReview.vue';
import AppMenuBar from '@/widgets/app-menu-bar/ui/AppMenuBar.vue';
import AppNavigation from '@/widgets/app-navigation/ui/AppNavigation.vue';
import CommandPalette from './CommandPalette.vue';
import AppStatusBar from '@/widgets/app-status-bar/ui/AppStatusBar.vue';
import { mergePluginNavigationPages } from '../../../automation/plugins/declarative.ts';
import { KICK_PROVIDER_ID } from '@/web-app/api/discovery.ts';
import { useHostedWorkspace } from '@/shared/model/hosted-workspace.ts';
import { useAppRuntime } from '../model/use-app-runtime.ts';
import { legacyTwitchPluginId, pluginPageRouteName, tabLocation } from '../router/tab-routes.ts';
import { screenDirection, type ScreenDirection } from '../model/screen-motion.ts';

import { useShellInteractions } from '../model/use-shell-interactions.ts';
import { useShellNavigation } from '../model/use-shell-navigation.ts';
import AppNotifications from './AppNotifications.vue';

const guideTaskState = provideGuideTaskState();
const hosted = useHostedWorkspace();
if (!hosted) {
  useAppRuntime();
  useDiagnostics();
  void loadResolutionPreference(useControlClient());
}
const diagnosticNavigation = useDiagnosticNavigation();
const commands = useTemplateRef<InstanceType<typeof CommandPalette>>('commands');
const menuBar = useTemplateRef<InstanceType<typeof AppMenuBar>>('menuBar');
const { unread } = diagnosticLog;

const { t } = useI18n();
const navigation = useNavigationStore();
const { activeTab, sidebarCollapsed } = storeToRefs(navigation);
const interactions = useShellInteractions(sidebarCollapsed, () => navigation.toggleSidebar());
const { drawerOpen, sidebarExpanded, sidebarRail, pullDistance, pullArmed, toggleSidebar, closeDrawer } = interactions;
const connection = useConnectionStore();
const { activeCreator, uniqueId, reconnectAttempt, reconnectDelayMs } = storeToRefs(connection);
const status = computed(() => hosted?.busy.value ? 'connecting' : connection.status);
const providers = provideProviderManager();
const nativeAvailable = computed(() => !!hosted || !providers.loaded.value || providers.rows.value.some(row => row.id === TIKTOK_PROVIDER_ID));
const providerConnections = computed(() => providers.rows.value.flatMap<LiveConnection>(row => {
  if (row.id === TIKTOK_PROVIDER_ID) return [];
  const platform = row.entry?.manifest?.name ?? providerDisplayName(row.id);
  const sessions = row.sessions.filter(session => !session.ended);
  if (!sessions.length) return [{ id: row.id, providerId: row.id, platform, channel: '', status: 'disconnected' }];
  return sessions.map(session => ({
    id: `${row.id}:${session.sessionId}`,
    providerId: row.id,
    roomId: session.channel?.roomId,
    platform,
    channel: session.channel?.handle ?? '',
    status: providerSessionStatus[session.state],
  }));
}));
const { pluginPages, pluginUis, snapshotReady } = storeToRefs(useAutomationStore());
const localeStore = useLocaleStore();
const { locale } = storeToRefs(localeStore);

const twitchProviderId = 'org.remakelive.twitch';
const nativeTwitchAvailable = computed(() => providers.canConnect(twitchProviderId));
const pluginNavigationPages = computed(() => hosted?.pluginPages.value ?? mergePluginNavigationPages(pluginPages.value, pluginUis.value)
  .filter(page => !nativeTwitchAvailable.value || page.pluginId !== legacyTwitchPluginId));
const { route, router, routeTab, sections, menuPages, navigate } = useShellNavigation(pluginNavigationPages, {
  activeTab, open: navigation.open,
}, drawerOpen, snapshotReady);

// Keep installed legacy packages and settings untouched. Redirect their old
// UI routes only when the replacement provider can actually connect.
watch([nativeTwitchAvailable, () => route.params.pluginId], ([available, id]) => {
  if (available && route.name === pluginPageRouteName && id === legacyTwitchPluginId) {
    void router.replace({ name: 'connections', query: { provider: twitchProviderId } });
  }
}, { immediate: true });

// Set synchronously, before the router view re-renders, so the entering screen already travels the right way.
const direction = ref<ScreenDirection>('forward');
watch(routeTab, (next, previous) => { direction.value = screenDirection(previous, next); }, { flush: 'sync' });
// vite-plugin-vue infers each page component's name from its filename, so
// keep-alive can match them without a manual `name` option.
const cachedTabPages = [
  'FeedPage',
  'PointsPage',
  'AnalyticsPage',
  'ConnectionsPage',
  'AutomationsPage',
  'PluginsPage',
  'RankingsPage',
  'SettingsPage',
];

function openFeed(session: LiveConnection): void {
  if (hosted) {
    void router.push(tabLocation(hosted.connected.value ? 'feed' : 'connect'));
    return;
  }
  if (session.status === 'idle' || session.status === 'disconnected' || session.status === 'error') {
    void router.push({ name: 'connections', query: { provider: session.providerId ?? TIKTOK_PROVIDER_ID } });
    return;
  }
  void router.push({
    name: 'feed',
    query: { provider: session.providerId ?? TIKTOK_PROVIDER_ID, name: session.platform, room: session.roomId },
  });
}

function disconnect(): void {
  if (hosted) hosted.disconnect();
  else connection.handleDisconnect();
}

function reconnect(): void {
  if (!hosted) return connection.handleReconnect();
  hosted.disconnect();
  connect();
}

function connect(): void {
  if (hosted) {
    if (hosted.handle.value.trim()) void hosted.connect();
    else void router.push(tabLocation('connect'));
    return;
  }
  const target = uniqueId.value.trim().replace(/^@/, '');
  if (target) {
    connection.handleConnect(target);
  } else {
    connection.handleConnect();
  }
}

// The desktop shell renders the menu bar natively (GTK header bar on Linux,
// Win32 menu bar on Windows) and reports activations back as pushes; dispatch
// them through the exact same handlers the in-page menu uses. The in-page bar
// stays mounted (hidden) so the menu model keeps shipping, but only one of
// the two is ever visible.
const desktopShell = !hosted && typeof window !== 'undefined' && !!window.ipc;
if (desktopShell) {
  useControlClient().onPush('shell-menu-action', (message) => {
    if (message.type !== 'shell-menu-action') return;
    const id = message.id;
    const separator = id.indexOf(':');
    const kind = separator < 0 ? id : id.slice(0, separator);
    const value = separator < 0 ? undefined : id.slice(separator + 1);
    if (kind === 'connect') connect();
    else if (kind === 'reconnect') connection.handleReconnect();
    else if (kind === 'disconnect') connection.handleDisconnect();
    else if (kind === 'navigate' && value) navigate(value);
    else if (kind === 'locale' && value) localeStore.setLocale(value as Locale);
    else if (kind === 'toggle-sidebar') toggleSidebar();
    else if (kind === 'commands') commands.value?.show();
    else if (kind === 'help' && value === 'guides') menuBar.value?.openGuides();
  });
}

</script>

<template>
  <WorkspaceLayout
    class="app-layout"
    :class="{ 'app-layout--automation': route.path === '/automations', 'app-layout--native-chrome': desktopShell }"
    :direction="direction"
    :drawer-open="drawerOpen"
    :close-label="t('navigation.toggleSidebar')"
    @close="closeDrawer"
    @content="interactions.contentRef.value = $event"
  >
    <template #header>
      <AppNotifications v-if="!hosted" @open-settings="router.push(tabLocation('settings'))" />
      <AppMenuBar
        ref="menuBar"
        v-show="!desktopShell"
        :status="status"
        :locale="locale"
        :pages="menuPages"
        :sidebar-expanded="sidebarExpanded"
        :guide-task-state="guideTaskState"
        @connect="connect"
        @disconnect="disconnect"
        @reconnect="reconnect"
        @navigate="navigate"
        @change-locale="localeStore.setLocale"
        @toggle-sidebar="toggleSidebar"
        @commands="commands?.show()"
      />
      <p v-if="hosted" role="status" class="web-status" :aria-label="hosted.copy.value.title">{{ hosted.status.value }}</p>
    </template>
    <template #navigation>
      <AppNavigation
        id="app-sidebar"
        class="app-layout__navigation"
        :class="{ 'app-layout__navigation--collapsed': sidebarRail, 'app-layout__navigation--open': drawerOpen }"
        :sections="sections"
        :collapsed="sidebarRail"
      />
    </template>
    <div
      v-if="pullDistance > 0"
      class="app-layout__pull"
      :class="{ 'app-layout__pull--armed': pullArmed }"
      :style="{ transform: `translate(-50%, ${pullDistance - 40}px)` }"
      role="status"
    >
      <IconRefresh
        class="app-layout__pull-icon"
        :style="{ transform: `rotate(${pullDistance * 3}deg)` }"
      />
      <span>{{ t(pullArmed ? 'navigation.pull.release' : 'navigation.pull.hint') }}</span>
    </div>
    <RouterView v-slot="{ Component }">
      <!-- Builtin tab pages stay mounted once visited: pinia stores are
           global, so remounting only rebuilt the DOM tree from scratch on
           every tab switch. Plugin/debug pages are excluded — a single
           component type serves many parameterised routes, and detached
           live views should not keep consuming a plugin's render loop. -->
      <Transition
        name="screen"
        mode="out-in"
      >
        <KeepAlive :include="cachedTabPages">
          <component :is="hosted && route.name === pluginPageRouteName ? null : Component" />
        </KeepAlive>
      </Transition>
    </RouterView>
    <!-- A browser source must stay attached to the DOM while its tab is hidden. -->
    <slot name="plugin" />
    <template #footer>
      <!-- The one review of Owner library changes (Cloud imports and profile changes), whatever page started them. -->
      <OwnerLibraryReview v-if="!hosted" />
      <CommandPalette
        ref="commands" :pages="menuPages" @sidebar="toggleSidebar"
        @guides="menuBar?.openGuides()" @diagnostics="diagnosticNavigation.open()"
      />
      <DiagnosticsPanel v-if="!hosted && diagnosticsOpen" />
      <AppStatusBar
        :inert="drawerOpen"
        :status="status"
        :hide-controls="routeTab === 'connect'"
        :providers="providerConnections"
        :creator="activeCreator"
        :relay-provider="hosted?.platform.value === 'kick' ? { id: KICK_PROVIDER_ID, name: 'Kick' } : undefined"
        :native-available="nativeAvailable"
        :reconnect-attempt="reconnectAttempt"
        :reconnect-delay-ms="reconnectDelayMs"
        :max-reconnect-attempts="connection.maxReconnectAttempts"
        @connect="connect"
        @disconnect="disconnect"
        @reconnect="reconnect"
        @open-feed="openFeed"
      >
        <ManagerEntry v-if="!hosted && ManagerEntry" :url="managerUrl" />
        <DesignDevtools v-if="DesignDevtools" />
        <BaseButton
          v-if="!hosted && route.path !== '/debug'"
          class="diagnostic-launcher"
          @click="diagnosticNavigation.open()"
        >
          {{ t('diagnostics.title') }}<span
            v-if="unread"
            aria-live="polite"
          > · {{ unread }}</span>
        </BaseButton>
      </AppStatusBar>
    </template>
  </WorkspaceLayout>
</template>
