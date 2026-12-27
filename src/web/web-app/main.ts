import { createApp } from 'vue';
import { detectLocale } from '@/shared/i18n/locale-preference.ts';
import { activateLocale, isLocale, i18n } from '@/shared/i18n/i18n.ts';
import WebApp from './WebApp.vue';
import '@/app/styles/app.generated.css';
import '@/app/styles/app-global.generated.css';

const locale = new URLSearchParams(location.search).get('locale');
await activateLocale(isLocale(locale) ? locale : detectLocale());
createApp(WebApp).use(i18n).mount('#app');
