import { memoryStorage } from '@/shared/lib/app-storage.ts';

export type AccountStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

// Privacy settings in embedded pages can deny storage even after a successful
// registration. Keep the session usable in memory until the page is closed.
export function accountStorage(): AccountStorage {
  const memory = memoryStorage();
  let tab: Storage | undefined;
  try { tab = window.sessionStorage; } catch { /* Memory only. */ }
  return {
    getItem(key) {
      try { return (tab ?? memory).getItem(key); } catch { return memory.getItem(key); }
    },
    setItem(key, value) {
      memory.setItem(key, value);
      try { tab?.setItem(key, value); } catch {
        try { tab?.removeItem(key); } catch { /* Storage has been disabled. */ }
        tab = undefined;
      }
    },
    removeItem(key) {
      memory.removeItem(key);
      try { window.sessionStorage.removeItem(key); } catch { /* Storage has been disabled. */ }
    },
  };
}
