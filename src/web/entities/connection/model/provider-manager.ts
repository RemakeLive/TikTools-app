import { TIKTOK_PROVIDER_ID } from '@automation/live-topics.ts';
import { computed, inject, onScopeDispose, provide, ref, watch, type InjectionKey, type Ref } from 'vue';
import { useCapabilityStore } from '@/entities/runtime/model/capabilities-store.ts';
import { errorMessage } from '@/shared/api/control-contracts.ts';
import type { LiveChannelsPage } from '@/entities/live-room/api/live-rooms-api.ts';
import type { ConnectionStatus } from '@/types.ts';
import { useControlClient } from '@/shared/api/use-control-client.ts';
import { useHostedWorkspace } from '@/shared/model/hosted-workspace.ts';

const LIST = 'live.provider.list';
const SESSIONS = 'live.provider.sessions';
const CHANNELS = 'live.provider.channels';
const CONNECT = 'live.provider.connect';
const DISCONNECT = 'live.provider.disconnect';
const PLATFORM_PREFIX = 'provider:';

export { TIKTOK_PROVIDER_ID };

export function providerDisplayName(id: string): string {
  if (id === TIKTOK_PROVIDER_ID) return 'TikTok LIVE';
  if (id === 'org.remakelive.kick') return 'Kick';
  if (id === 'org.remakelive.twitch') return 'Twitch';
  return id;
}

type ProviderSource = 'local' | 'installed' | 'bundled';
type ProviderSessionState = 'connecting' | 'connected' | 'reconnecting' | 'disconnected' | 'error';

export const providerSessionStatus = {
  connecting: 'connecting',
  connected: 'connected',
  reconnecting: 'retrying',
  disconnected: 'disconnected',
  error: 'error',
} satisfies Record<ProviderSessionState, ConnectionStatus>;

export interface CatalogItem {
  publisher: string;
  id: string;
  name: string;
  release: string;
}

export interface ProviderEntry {
  id: string;
  enabled: boolean;
  source?: ProviderSource;
  manifest?: {
    name: string;
    version: string;
    protocol: number;
    capabilities?: string[];
    authentication?: string[];
  };
  rollbackAvailable: boolean;
  error?: string;
}

interface ProviderSession {
  sessionId: string;
  platform: string;
  stream: string;
  state: ProviderSessionState;
  ended?: boolean;
  channel?: { handle: string; roomId?: string };
  error?: { message: string };
}

export function normalizedHandle(handle: string): string {
  return handle.trim().replace(/^@/, '').toLowerCase();
}

function active(session: ProviderSession): boolean {
  return session.platform.startsWith(PLATFORM_PREFIX) && session.state !== 'disconnected';
}

function sessionKey(session: ProviderSession): string {
  return JSON.stringify([session.platform, session.stream]);
}

function useProviderSessions(available: Readonly<Ref<boolean>>) {
  const client = useControlClient();
  const sessions = ref(new Map<string, ProviderSession>());
  const sessionError = ref('');
  let changedDuringRefresh: Map<string, ProviderSession> | undefined;

  function accept(session: ProviderSession): void {
    if (!session.platform.startsWith(PLATFORM_PREFIX)) return;
    const key = sessionKey(session);
    const current = sessions.value.get(key);
    if ((session.ended || session.state === 'disconnected') && current && current.sessionId !== session.sessionId) return;
    changedDuringRefresh?.set(key, session);
    applyAccepted(session);
  }

  // Buffered updates already passed the stale-session guard when received.
  // The fetched baseline may describe an older session for the same stream.
  function applyAccepted(session: ProviderSession): void {
    const key = sessionKey(session);
    if (!active(session)) {
      sessions.value.delete(key);
      return;
    }
    // Retrying a channel creates a new stream. Retire only its previous terminal
    // error, leaving other channels and concurrent live sessions untouched.
    const handle = normalizedHandle(session.channel?.handle ?? '');
    if (handle) {
      for (const [otherKey, other] of sessions.value) {
        if (otherKey === key || other.platform !== session.platform || !other.channel?.handle) continue;
        if (normalizedHandle(other.channel.handle) !== handle) continue;
        if (other.ended) sessions.value.delete(otherKey);
        else if (session.ended) {
          sessions.value.delete(key);
          return;
        }
      }
    }
    sessions.value.set(key, session);
  }

  async function refreshSessions(): Promise<void> {
    if (!available.value) return;
    const changes = new Map<string, ProviderSession>();
    changedDuringRefresh = changes;
    try {
      const baseline = await client.call<ProviderSession[]>(SESSIONS, {});
      if (changedDuringRefresh !== changes) return;
      sessions.value = new Map(baseline.filter(active).map((session) => [sessionKey(session), session]));
      changedDuringRefresh = undefined;
      for (const session of changes.values()) applyAccepted(session);
      sessionError.value = '';
    } catch (error) {
      if (changedDuringRefresh === changes) {
        changedDuringRefresh = undefined;
        sessionError.value = errorMessage(error);
      }
    }
  }

  watch(available, (enabled, _previous, cleanup) => {
    if (!enabled) return;
    const off = client.onTopic<{ session: ProviderSession }>('live.platform.session', ({ session }) => accept(session));
    const offGap = client.onGap(() => { void refreshSessions(); });
    cleanup(() => {
      changedDuringRefresh = undefined;
      sessions.value.clear();
      off();
      offGap();
    });
  }, { immediate: true });

  function forProvider(id: string): ProviderSession[] {
    return [...sessions.value.values()].filter((session) => session.platform === `${PLATFORM_PREFIX}${id}`);
  }

  return { refreshSessions, sessionError, sessions, forProvider };
}

function createProviderManager() {
  const client = useControlClient();
  const relayOnly = Boolean(useHostedWorkspace());
  const capabilities = useCapabilityStore();
  const available = computed(() => !relayOnly && capabilities.supports(LIST) === true);
  const supportsSessions = computed(() => !relayOnly && capabilities.supports(SESSIONS) === true);
  const { refreshSessions, sessionError, sessions, forProvider } = useProviderSessions(supportsSessions);
  const entries = ref<ProviderEntry[]>([]);
  const loading = ref(false);
  const loaded = ref(false);
  const error = ref('');
  let inventoryRequest = 0;
  let inventoryScope = 0;

  async function refreshInventory(): Promise<void> {
    if (!available.value) return;
    const request = ++inventoryRequest;
    loading.value = true;
    error.value = '';
    try {
      const inventory = await client.call<ProviderEntry[]>(LIST, {});
      if (request !== inventoryRequest) return;
      entries.value = inventory;
      loaded.value = true;
    } catch (failure) {
      if (request === inventoryRequest) error.value = errorMessage(failure);
    } finally {
      if (request === inventoryRequest) loading.value = false;
    }
  }

  async function refresh(): Promise<void> {
    await Promise.all([refreshInventory(), refreshSessions()]);
  }

  watch(available, (enabled) => {
    if (enabled) void refreshInventory();
    else {
      inventoryScope += 1;
      inventoryRequest += 1;
      error.value = '';
      entries.value = [];
      loaded.value = false;
      loading.value = false;
    }
  }, { immediate: true });
  watch(supportsSessions, (enabled) => {
    if (enabled) void refreshSessions();
  }, { immediate: true });
  onScopeDispose(() => {
    inventoryScope += 1;
    inventoryRequest += 1;
  });

  const rows = computed(() => {
    const ids = new Set(entries.value.map(({ id }) => id));
    // A stream can survive a registry update or the removal of its package.
    for (const session of sessions.value.values()) ids.add(session.platform.slice(PLATFORM_PREFIX.length));
    return [...ids].map((id) => ({ id, entry: entries.value.find((entry) => entry.id === id), sessions: forProvider(id) }));
  });

  function availableForTikTok(capability: string): boolean {
    // Hosted sessions can follow one public handle. Only the native host
    // owns provider packages, browsing, cookies and background monitoring.
    if (relayOnly) return capability === 'live.connect';
    if (!loaded.value) return !available.value;
    const entry = entries.value.find(({ id }) => id === TIKTOK_PROVIDER_ID);
    return Boolean(entry?.enabled && !entry.error && entry.manifest?.capabilities?.includes(capability));
  }

  function canConnect(id: string): boolean {
    const entry = entries.value.find((row) => row.id === id);
    return capabilities.supports(CONNECT) === true
      && id !== TIKTOK_PROVIDER_ID
      && Boolean(entry?.enabled && !entry.error && entry.manifest?.capabilities?.includes('live.ingest'));
  }

  // Legacy hosts without discovery retain the built-in TikTok form.
  // Generic ingest has no host RPC for credentials or background monitoring.
  function connectionOptions(id: string) {
    const native = id === TIKTOK_PROVIDER_ID;
    const connect = native ? availableForTikTok('live.connect') : canConnect(id);
    const local = native && connect && !relayOnly;
    const monitor = local && ['live.monitor.status', 'live.monitor.start', 'live.monitor.stop']
      .every(method => capabilities.supports(method) !== false);
    return {
      connect,
      monitor,
      autoConnect: monitor,
      authentication: local ? 'session-cookie' as const : undefined,
      openFeed: connect && (native || supportsSessions.value),
    };
  }

  function canBrowse(id: string): boolean {
    return canConnect(id) && capabilities.supports(CHANNELS) === true
      && entries.value.some(entry => entry.id === id && entry.manifest?.capabilities?.includes('live.discovery')
        && entry.manifest.authentication?.includes('guest'));
  }

  async function browse(id: string) {
    if (!canBrowse(id)) throw Error('Directory unavailable');
    const page = await client.call<LiveChannelsPage>(CHANNELS, { providerId: id });
    if (page.source !== id || !Array.isArray(page.rooms) || !canBrowse(id)) throw Error('Directory changed');
    return page.rooms;
  }

  function newStream(): string {
    return globalThis.crypto?.randomUUID?.()
      ?? `stream-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  }

  async function connect(id: string, channel: string, stream = newStream()): Promise<void> {
    await client.call(CONNECT, { providerId: id, channel, stream });
  }

  async function disconnect(id: string, stream: string, sessionId: string): Promise<void> {
    await client.call(DISCONNECT, { providerId: id, stream, expectedSessionId: sessionId });
    await refreshSessions();
  }

  function catalog(): Promise<CatalogItem[]> {
    return client.call('ui.provider.catalog', {});
  }

  async function install(item: CatalogItem): Promise<string> {
    const scope = inventoryScope;
    try {
      const entry = await client.call<ProviderEntry>('ui.provider.install', { providerId: item.id, release: item.release });
      if (available.value && scope === inventoryScope) {
        entries.value = [...entries.value.filter(row => row.id !== entry.id), entry];
      }
      return entry.id;
    } finally {
      // The registry may have committed even if directory sync failed.
      if (scope === inventoryScope) await refreshInventory();
    }
  }

  async function remove(providerId: string): Promise<void> {
    const scope = inventoryScope;
    try {
      await client.call('ui.provider.remove', { providerId });
    } finally {
      if (scope === inventoryScope) await refreshInventory();
    }
  }

  async function setEnabled(providerId: string, enabled: boolean): Promise<void> {
    const scope = inventoryScope;
    try {
      await client.call('ui.provider.enable', { providerId, enabled });
      if (available.value && scope === inventoryScope) {
        entries.value = entries.value.map(entry => entry.id === providerId ? { ...entry, enabled } : entry);
      }
    } finally {
      if (scope === inventoryScope) await refreshInventory();
    }
  }

  return {
    desktop: !relayOnly && Boolean(window.ipc), catalog, install, remove, setEnabled,
    available, loading, loaded, error, sessionError, rows, refresh, availableForTikTok, canConnect, connect, disconnect,
    supportsSessions, newStream, connectionOptions, canBrowse, browse,
    canDisconnect: computed(() => capabilities.supports(DISCONNECT) === true),
  };
}

export type ProviderManager = ReturnType<typeof createProviderManager>;
const providerManagerKey: InjectionKey<ProviderManager> = Symbol('provider-manager');

export function provideProviderManager(): ProviderManager {
  const manager = createProviderManager();
  provide(providerManagerKey, manager);
  return manager;
}

export function useProviderManager(): ProviderManager {
  return inject(providerManagerKey, undefined) ?? createProviderManager();
}
