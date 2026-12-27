import { createApp } from 'vue';
import { detectLocale } from '@/shared/i18n/locale-preference.ts';
import { activateLocale, isLocale, i18n } from '@/shared/i18n/i18n.ts';
import WebApp from './WebApp.vue';
import { applyWebTheme } from './theme.ts';
import '@/app/styles/app.generated.css';

const locale = new URLSearchParams(location.search).get('locale');
await activateLocale(isLocale(locale) ? locale : detectLocale());
applyWebTheme('system');
createApp(WebApp).use(i18n).mount('#app');
