import type { App } from 'vue';
import { syncLocaleWithHostKey } from '@/shared/i18n/locale-store.ts';
import { createControlClient } from '@/shared/api/control-client.ts';
import { configureAppStorage, memoryStorage } from '@/shared/lib/app-storage.ts';

/** Remote operations go through the account API. Never fall back to ambient window.ipc. */
export function createHostedClient() {
  const storage = { local: memoryStorage(), session: memoryStorage() };
  configureAppStorage(kind => storage[kind]);
  return createControlClient({
    transport: {
      attach() {},
      detach() {},
      send() { throw new Error('Native commands require the desktop application'); },
    },
  });
}

export function configureHostedWorkspace(app: App) {
  app.provide(syncLocaleWithHostKey, false);
  app.onUnmount(() => configureAppStorage(undefined));
}
