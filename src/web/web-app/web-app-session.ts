import { ref } from 'vue';
import type { AccountStorage } from './session-storage.ts';
import type { WebSession } from './api/backend-client.ts';

const sessionKey = 'tiktools-web-session';
const expiryKey = sessionKey + '-expiry';
const displayEmailKey = sessionKey + '-email';

/** The tab owns one saved workspace session and its expiry timer. */
export function useWebAppSession(storage: AccountStorage, expire: () => void) {
  const restoring = ref(Boolean(storage.getItem(sessionKey)));

  function read() {
    const token = storage.getItem(sessionKey);
    if (!token) return;
    const expiresAt = Number(storage.getItem(expiryKey));
    return {
      token,
      email: storage.getItem(displayEmailKey) ?? '',
      expired: expiresAt > 0 && expiresAt * 1000 <= Date.now(),
    };
  }

  function save(session: WebSession, email: string): void {
    storage.setItem(sessionKey, session.token);
    storage.setItem(expiryKey, String(session.expiresAt));
    storage.setItem(displayEmailKey, email);
  }

  function clear(): void {
    storage.removeItem(expiryKey);
    storage.removeItem(displayEmailKey);
    storage.removeItem(sessionKey);
  }

  let expiryTimer: number | undefined;
  function stopExpiry(): void {
    window.clearTimeout(expiryTimer);
  }

  function scheduleExpiry() {
    stopExpiry();
    const seconds = Number(storage.getItem(expiryKey));
    if (!seconds || !Number.isFinite(seconds)) return;
    const remaining = seconds * 1000 - Date.now();
    if (remaining <= 0) expire();
    else expiryTimer = window.setTimeout(scheduleExpiry, Math.min(remaining, 2_000_000_000));
  }

  return { restoring, read, save, clear, scheduleExpiry, stopExpiry };
}
