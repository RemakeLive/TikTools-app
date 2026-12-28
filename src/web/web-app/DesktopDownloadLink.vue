<script setup lang="ts">
import IconDownload from '@/shared/ui/icon/icons/IconDownload.vue';
import { DESKTOP_DOWNLOAD_URL } from './origins.ts';
</script>

<template>
  <a class="web-download" :href="DESKTOP_DOWNLOAD_URL" target="_blank" rel="noopener noreferrer">
    <IconDownload :size="18" aria-hidden="true" />
    <span><slot /></span>
  </a>
</template>
