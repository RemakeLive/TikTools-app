<script setup lang="ts">
import { computed } from 'vue';
import type { Locale } from '@/shared/i18n/supported-locales.ts';
import IconArrowUpRight from '@/shared/ui/icon/icons/IconArrowUpRight.vue';
import IconDownload from '@/shared/ui/icon/icons/IconDownload.vue';
import { DESKTOP_DOWNLOAD_URL } from './origins.ts';

const props = defineProps<{
  resource: 'download' | 'handbook' | 'home' | 'reference';
  locale?: Locale;
  url?: string;
}>();
const href = computed(() => {
  if (props.resource === 'download') return DESKTOP_DOWNLOAD_URL;
  if (props.resource === 'handbook') return '../' + (props.locale ?? 'en') + '/user/web-app.html';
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
