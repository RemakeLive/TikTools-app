<script setup lang="ts">
import type { Locale } from '@/shared/i18n/supported-locales.ts';
import IconArrowUpRight from '@/shared/ui/icon/icons/IconArrowUpRight.vue';
import IconDownload from '@/shared/ui/icon/icons/IconDownload.vue';
import { DESKTOP_DOWNLOAD_URL } from './origins.ts';

defineProps<{ resource: 'download' | 'handbook'; locale?: Locale }>();
</script>

<template>
  <a
    :class="resource === 'download' ? 'web-download' : 'web-handbook'"
    :href="resource === 'download' ? DESKTOP_DOWNLOAD_URL : `../${locale ?? 'en'}/user/web-app.html`"
    target="_blank"
    rel="noopener noreferrer"
  >
    <IconDownload v-if="resource === 'download'" :size="18" aria-hidden="true" />
    <span><slot /></span>
    <IconArrowUpRight v-if="resource === 'handbook'" :size="14" aria-hidden="true" />
  </a>
</template>
