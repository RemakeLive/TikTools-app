import { createApp } from 'vue';
import { i18n } from '@/shared/i18n/i18n.ts';
import WebApp from './WebApp.vue';
import { applyWebTheme } from './theme.ts';
import '@/app/styles/app.generated.css';

applyWebTheme('system');
createApp(WebApp).use(i18n).mount('#app');
