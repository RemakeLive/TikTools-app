import { createMemoryHistory } from 'vue-router';
import { mountWorkspace } from '@/app/mount-workspace.ts';
import { detectLocale } from '@/shared/i18n/locale-preference.ts';
import { isLocale } from '@/shared/i18n/supported-locales.ts';
import { configureHostedWorkspace, createHostedClient } from './workspace.ts';
import DesktopGoogleAccess from './DesktopGoogleAccess.vue';
import WebApp from './WebApp.vue';
import './workspace.generated.css';

const locale = new URLSearchParams(location.search).get('locale');
const desktop = location.pathname.endsWith('/login.html') && location.hash.startsWith('#desktop-google');
const client = createHostedClient();
await mountWorkspace({
  client,
  locale: isLocale(locale) ? locale : detectLocale(),
  // Preserve the landing/demo URL and keep runtime navigation out of the parent history.
  history: createMemoryHistory(),
  root: desktop ? DesktopGoogleAccess : WebApp,
  configure(app) {
    configureHostedWorkspace(app);
    app.onUnmount(() => client.detach());
  },
});
