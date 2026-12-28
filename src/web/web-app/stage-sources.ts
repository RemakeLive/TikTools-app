import type { AccountStorage } from './session-storage.ts';
import { isPlainRecord } from '@/shared/api/control-wire.ts';
import type { OverlayToken, WebBackendClient } from './api/backend-client.ts';

const key = 'tiktools-web-stage';

// Retain browser sources only for the current tab's authenticated session.
// Never put read tokens in portable documents or the opaque plugin frame.
export function stageSources(client: WebBackendClient, storage: AccountStorage) {
  const outputs = new Map<string, unknown>();
  return {
    restore(available: string[]) {
      const previous = storage.getItem(key);
      if (!previous) return;
      try {
        const snapshot: unknown = JSON.parse(previous);
        if (!isPlainRecord(snapshot) || !Array.isArray(snapshot.outputs) || typeof snapshot.selected !== 'string') return;
        for (const row of snapshot.outputs) {
          if (Array.isArray(row) && available.includes(row[0])) outputs.set(row[0], row[1]);
        }
        if (outputs.has(snapshot.selected)) return snapshot.selected;
      } catch {
        storage.removeItem(key);
      }
    },
    async select(id: string) {
      // A revoked source stays disconnected until the user explicitly requests another URL.
      if (!outputs.has(id)) return client.issueOverlayToken(id);
      return client.activeOverlayToken(id, outputs.get(id));
    },
    last(available: string[]) {
      // Returning to an editor should restore its most recent project, including
      // a revoked source. A different editor has an independent selection.
      return [...outputs.keys()].reverse().find(id => available.includes(id)) ?? available[0];
    },
    remember(selected: string, token?: OverlayToken) {
      outputs.delete(selected);
      outputs.set(selected, token);
      storage.setItem(key, JSON.stringify({ selected, outputs: [...outputs] }));
    },
    clear() {
      outputs.clear();
      storage.removeItem(key);
    },
  };
}
