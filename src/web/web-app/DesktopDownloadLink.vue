<script setup lang="ts">
import { DESKTOP_DOWNLOAD_URL } from './origins.ts';
</script>

<template>
  <a :href="DESKTOP_DOWNLOAD_URL" target="_blank" rel="noopener noreferrer"><slot /></a>
</template>
