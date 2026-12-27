import { computed, ref } from 'vue';

import type { ControlClient } from '@/shared/api/control-client.ts';
import { errorMessage } from '@/shared/api/control-client.ts';
import { useOpenFeedPreference } from './open-feed-preference.ts';
import {
  addRecentUsername,
  getRecentUsernames,
  getSavedUsername,
  saveUsername,
} from '../lib/creator-preferences.ts';
import type { ConnectionStatus } from '@/types.ts';

export interface LiveStatusResult {
  connected: boolean;
  uniqueId: string | null;
  roomId: string | null;
  connectionId: string | null;
  native: boolean;
}

export interface ConnectionCallbacks {
  /** Optional, user-enabled navigation to the feed after a connection event. */
  goFeed: () => void;
  translate: (key: string) => string;
}

function normalizeUsername(value: string): string {
  return value.trim().replace(/^@/, '');
}

const MAX_RECONNECT_ATTEMPTS = 5;

export function useConnection(control: ControlClient, callbacks: ConnectionCallbacks) {
  const uniqueId = ref(getSavedUsername());
  const cookie = ref('');
  const consent = ref(false);
  const useCookie = computed({
    get: () => control.desktopOwner === true && consent.value,
    set: (value: boolean) => {
      consent.value = control.desktopOwner === true && value;
      if (!consent.value) cookie.value = '';
    },
  });
  const sessionCookie = computed(() => useCookie.value ? cookie.value.trim() : '');
  const activeCreator = ref(getSavedUsername());
  const activeCreatorRef = ref(getSavedUsername());
  const recents = ref<string[]>(getRecentUsernames());
  const status = ref<ConnectionStatus>('idle');
  const error = ref('');
  // Opt-in: most users want to inspect the connection result where they are.
  const openFeedAfterConnect = useOpenFeedPreference();
  const setOpenFeedAfterConnect = (value: boolean): void => { openFeedAfterConnect.value = value; };
  const reconnectAttempt = ref<number | null>(null);
  const reconnectDelayMs = ref<number | null>(null);
  let revision = 0;
  let statusRefresh = 0;
  // The connected topic has no request ID. Direct requests can match a
  // creator, but only the Pick LIVE reply identifies the selected creator.
  let pending: { revision: number; target?: string; openFeed: boolean } | undefined;
  const beginRequest = (target?: string): number => {
    revision += 1;
    pending = { revision, target, openFeed: openFeedAfterConnect.value };
    return revision;
  };
  const matchesTarget = (target: string, creator?: string | null) =>
    normalizeUsername(creator ?? '').toLowerCase() === target.toLowerCase();
  const finishRequest = (request: number, connected: boolean, creator?: string | null) => {
    if (pending?.revision !== request) return;
    const { target, openFeed } = pending;
    pending = undefined;
    if (!connected || !openFeed || !openFeedAfterConnect.value || !creator) return;
    if (target && !matchesTarget(target, creator)) return;
    callbacks.goFeed();
  };
  const unsubscribers: Array<() => void> = [];
  const subscribe: ControlClient['onTopic'] = (topic, handler) => {
    const unsubscribe = control.onTopic(topic, handler);
    unsubscribers.push(unsubscribe);
    return unsubscribe;
  };

  const noteCreatorSeen = (clean: string, persist: boolean): void => {
    activeCreator.value = clean;
    activeCreatorRef.value = clean;
    uniqueId.value = clean;
    recents.value = addRecentUsername(clean);
    if (persist) saveUsername(clean);
  };

  const mergeRecentNames = (names: string[]): void => {
    if (names.length > 0) {
      recents.value = [...new Set([...names, ...recents.value])].slice(0, 10);
    }
  };

  const clearReconnect = (): void => {
    reconnectAttempt.value = null;
    reconnectDelayMs.value = null;
  };

  subscribe<{ attempt: number; delayMs: number }>('live.reconnecting', (data) => {
    revision += 1;
    status.value = 'retrying';
    error.value = '';
    reconnectAttempt.value = Number.isFinite(data?.attempt) ? data.attempt : null;
    reconnectDelayMs.value = Number.isFinite(data?.delayMs) ? data.delayMs : null;
  });
  subscribe<{ phase: string; message: string }>('live.error', (data) => {
    revision += 1;
    status.value = 'error';
    error.value = data.message;
    clearReconnect();
  });
  subscribe<{ uniqueId?: string | null }>('live.connected', (data) => {
    if (pending?.revision === revision) {
      if (!pending.target || !matchesTarget(pending.target, data.uniqueId)) return;
    }
    const request = revision++;
    status.value = 'connected';
    error.value = '';
    clearReconnect();
    if (data.uniqueId) noteCreatorSeen(normalizeUsername(data.uniqueId), false);
    finishRequest(request, true, data.uniqueId);
  });
  subscribe('live.disconnected', () => {
    revision += 1;
    if (status.value !== 'error') status.value = 'disconnected';
    clearReconnect();
  });

  const requestConnect = async (
    target: string,
    sessionCookie: string,
    roomId?: string,
  ): Promise<void> => {
    const requestRevision = beginRequest(target);
    try {
      const result = await control.call<LiveStatusResult>('live.connect', {
        uniqueId: target,
        sessionCookie,
        ...(roomId ? { roomId } : {}),
      });
      if (requestRevision !== revision) return;
      if (!result.connected) status.value = 'disconnected';
      finishRequest(requestRevision, result.connected, result.uniqueId);
    } catch (failure) {
      if (requestRevision !== revision) return;
      finishRequest(requestRevision, false);
      status.value = 'error';
      error.value = errorMessage(failure);
    }
  };

  /** Shared by direct and monitored connections: the monitor never calls live.connect. */
  const prepareConnection = (target: string): void => {
    error.value = '';
    activeCreator.value = target;
    activeCreatorRef.value = target;
    uniqueId.value = target;
    saveUsername(target);
    recents.value = addRecentUsername(target);
  };

  const resolveTarget = (userToConnect?: string): string => {
    const target = normalizeUsername(userToConnect || uniqueId.value);
    if (!target) error.value = callbacks.translate('connection.handleRequired');
    return target;
  };

  const handleConnect = (userToConnect?: string, roomId?: string): void => {
    const target = resolveTarget(userToConnect);
    if (!target) return;
    prepareConnection(target);
    status.value = 'connecting';
    clearReconnect();
    void requestConnect(target, sessionCookie.value, roomId);
  };

  /** Persists the creator and applies the feed preference before live.monitor.start. */
  const prepareMonitoredConnection = (userToConnect?: string): string => {
    const target = resolveTarget(userToConnect);
    if (!target) return '';
    prepareConnection(target);
    pending = undefined;
    if (openFeedAfterConnect.value) callbacks.goFeed();
    clearReconnect();
    return target;
  };

  const handleConnectRoom = (uniqueId: string, roomId: string): void => {
    handleConnect(uniqueId, roomId);
  };

  const handlePickLive = (): void => {
    const requestRevision = beginRequest();
    error.value = '';
    status.value = 'connecting';
    clearReconnect();
    const previousCreator = activeCreatorRef.value;
    activeCreator.value = callbacks.translate('connection.searchingRooms');
    void control
      .call<LiveStatusResult>('live.pick', { sessionCookie: sessionCookie.value })
      .then((result) => {
        if (requestRevision !== revision || pending?.revision !== requestRevision) return;
        const picked = normalizeUsername(result.uniqueId ?? '');
        if (result.connected && picked) {
          revision += 1;
          status.value = 'connected';
          noteCreatorSeen(picked, false);
        } else {
          status.value = 'disconnected';
          activeCreator.value = previousCreator;
        }
        finishRequest(requestRevision, result.connected, picked);
      })
      .catch((failure: unknown) => {
        if (requestRevision !== revision || pending?.revision !== requestRevision) return;
        finishRequest(requestRevision, false);
        status.value = 'error';
        error.value = errorMessage(failure);
        activeCreator.value = previousCreator;
      });
  };

  const handleDisconnect = (): void => {
    const requestRevision = ++revision;
    void control.call('live.disconnect', {}).catch((failure: unknown) => {
      if (requestRevision !== revision) return;
      error.value = errorMessage(failure);
    });
    status.value = 'disconnected';
    error.value = '';
    activeCreator.value = activeCreatorRef.value;
    clearReconnect();
  };

  const handleReconnect = (): void => {
    if (activeCreatorRef.value) handleConnect(activeCreatorRef.value);
  };

  const handleSelectRecent = (username: string): void => {
    uniqueId.value = username;
    handleConnect(username);
  };

  const setUniqueId = (value: string): void => {
    uniqueId.value = value;
    if (normalizeUsername(value) && error.value === callbacks.translate('connection.handleRequired')) error.value = '';
  };
  const setCookie = (value: string): void => {
    cookie.value = useCookie.value ? value : '';
  };

  const refreshStatus = async (onActive?: (session: { uniqueId: string; roomId: string }) => void): Promise<void> => {
    const requestRevision = revision;
    const refresh = ++statusRefresh;
    try {
      const result = await control.call<LiveStatusResult>('live.status', {});
      if (requestRevision !== revision || refresh !== statusRefresh) return;
      if (result.connected) {
        status.value = 'connected';
        clearReconnect();
        if (result.uniqueId) noteCreatorSeen(normalizeUsername(result.uniqueId), false);
        if (result.uniqueId && result.roomId) onActive?.({ uniqueId: result.uniqueId, roomId: result.roomId });
      } else {
        status.value = 'disconnected';
        clearReconnect();
      }
    } catch (failure) {
      if (requestRevision === revision && refresh === statusRefresh) console.warn(`live status refresh failed: ${errorMessage(failure)}`);
    }
  };

  return {
    uniqueId,
    cookie,
    useCookie,
    sessionCookie,
    cookieAvailable: control.desktopOwner === true,
    activeCreator,
    recents,
    status,
    error,
    openFeedAfterConnect,
    setOpenFeedAfterConnect,
    reconnectAttempt,
    reconnectDelayMs,
    maxReconnectAttempts: MAX_RECONNECT_ATTEMPTS,
    noteCreatorSeen,
    mergeRecentNames,
    handleConnect,
    handleConnectRoom,
    prepareMonitoredConnection,
    handlePickLive,
    handleDisconnect,
    handleReconnect,
    handleSelectRecent,
    setUniqueId,
    setCookie,
    refreshStatus,
    dispose: () => {
      revision += 1;
      useCookie.value = false;
      while (unsubscribers.length > 0) unsubscribers.pop()?.();
    },
  };
}
