<script setup lang="ts">
import { computed } from 'vue';
import type { Locale } from '@/shared/i18n/supported-locales.ts';
import IconArrowUpRight from '@/shared/ui/icon/icons/IconArrowUpRight.vue';
import IconDownload from '@/shared/ui/icon/icons/IconDownload.vue';
import { DESKTOP_DOWNLOAD_URL } from '@/shared/lib/product.ts';

const props = defineProps<{
  resource: 'download' | 'handbook' | 'home' | 'reference';
  locale?: Locale;
  url?: string;
  tutorial?: string;
}>();
const chapters: Readonly<Record<string, string>> = {
  webConnection: 'connect', feed: 'connect', feedInspector: 'connect',
  webVariables: 'profile', webEvents: 'rule',
  webSpeak: 'actions', webModerate: 'actions', webBonus: 'actions', webPoints: 'actions', webAnalytics: 'actions',
  webPlugins: 'stage', webStageAlerts: 'stage', webAccount: 'documents', webSettings: 'troubleshooting',
};
const href = computed(() => {
  if (props.resource === 'download') return DESKTOP_DOWNLOAD_URL;
  if (props.resource === 'handbook') {
    const chapter = props.tutorial && chapters[props.tutorial];
    return '../' + (props.locale ?? 'en') + '/user/web-app.html' + (chapter ? '#' + chapter : '');
  }
  return props.url;
});
</script>

<template>
  <a
    :class="'web-' + resource" :href="href"
    :target="resource === 'home' ? '_top' : '_blank'" rel="noopener noreferrer"
  >
    <IconDownload v-if="resource === 'download'" :size="18" aria-hidden="true" />
    <slot name="icon" />
    <span><slot /></span>
    <IconArrowUpRight v-if="resource === 'handbook'" :size="14" aria-hidden="true" />
  </a>
</template>
