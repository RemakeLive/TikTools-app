import { computed, reactive } from 'vue';
import { appStorage } from '@/shared/lib/app-storage.ts';

// Keep the original TikTok key. Other providers opt in independently.
export function useOpenFeedPreference(provider: () => string = () => '') {
  const values = reactive(new Map<string, boolean>());
  function key() {
    const id = provider();
    return 'connection.openFeedAfterConnect' + (id ? '.' + id : '');
  }
  return computed({
    get() {
      const name = key();
      const local = values.get(name);
      if (local !== undefined) return local;
      try { return appStorage().getItem(name) === '1'; }
      catch { return false; }
    },
    set(value: boolean) {
      const name = key();
      values.set(name, value);
      try { appStorage().setItem(name, value ? '1' : '0'); }
      catch { /* Keep the session preference when storage is unavailable. */ }
    },
  });
}
