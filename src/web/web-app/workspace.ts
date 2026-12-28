import { createPinia } from 'pinia';
import type { App } from 'vue';
import { createRouter, createMemoryHistory } from 'vue-router';
import { builtinTabPaths } from '@/app/router/tab-routes.ts';
import { builtinPages } from '@/app/model/use-shell-navigation.ts';
import { createControlClient } from '@/shared/api/control-client.ts';
import { controlClientKey } from '@/shared/api/use-control-client.ts';
import { configureAppStorage, memoryStorage } from '@/shared/lib/app-storage.ts';

export function installWorkspace(app: App) {
  // Keep router state inside this frame. Neither demo URLs nor host IPC belong to the account.
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', redirect: builtinTabPaths.connect },
      ...builtinPages.map(({ tab }) => ({ path: builtinTabPaths[tab], name: tab, children: [] })),
      { path: '/stage', name: 'stage', children: [] },
    ],
  });
  const storage = { local: memoryStorage(), session: memoryStorage() };
  configureAppStorage(kind => storage[kind]);
  const control = createControlClient({
    transport: {
      attach() {},
      detach() {},
      send() { throw new Error('Native commands require the desktop application'); },
    },
  });
  app.use(createPinia()).use(router).provide(controlClientKey, control);
  app.onUnmount(() => {
    control.detach();
    router.options.history.destroy();
    configureAppStorage(undefined);
  });
}
