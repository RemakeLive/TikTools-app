import { createApp, type App as VueApp, type Component } from 'vue';
import type { RouterHistory } from 'vue-router';
import { componentMotionKey } from '@remakelive/ui';
import { MotionPlugin } from '@vueuse/motion';
import { createPinia, disposePinia } from 'pinia';
import type { ControlClient } from '@/shared/api/control-client.ts';
import { controlClientKey } from '@/shared/api/use-control-client.ts';
import { activateLocale, i18n, type Locale } from '@/shared/i18n/i18n.ts';
import { installRemakeLocale } from '@/shared/i18n/remake-ui.ts';
import App from './App.vue';
import './styles/plugin.generated.css';
import './styles/guided-help.generated.css';
import './styles/app.generated.css';
import './styles/app-global.generated.css';
import { createAppRouter } from './router/router.ts';

/** Explicit shared assembly only; importing this module never mounts an app or selects a transport. */
export async function mountWorkspace(options: {
  client: ControlClient;
  locale: Locale;
  target?: string | Element;
  history?: RouterHistory;
  root?: Component;
  configure?(app: VueApp): void;
}): Promise<VueApp> {
  const pinia = createPinia();
  const router = createAppRouter(options.history);
  const app = createApp(options.root ?? App).use(pinia).use(i18n).use(installRemakeLocale).use(router).use(MotionPlugin, { excludePresets: true }).provide(controlClientKey, options.client);
  app.provide(componentMotionKey, true);
  options.configure?.(app);
  app.onUnmount(() => {
    disposePinia(pinia);
    router.options.history.destroy();
  });
  try {
    await Promise.all([activateLocale(options.locale), router.isReady()]);
    app.mount(options.target ?? '#app');
  } catch (failure) {
    disposePinia(pinia); router.options.history.destroy(); options.client.detach();
    throw failure;
  }
  return app;
}
