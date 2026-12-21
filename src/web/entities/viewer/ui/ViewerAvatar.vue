<script setup lang="ts">
import { Avatar } from '@remakelive/ui';

withDefaults(defineProps<{
  handle: string;
  src?: string | null;
  size?: number;
}>(), { size: 24 });
</script>

<template>
  <Avatar
    class="viewer-avatar"
    :name="handle"
    :src="src"
    :size="size"
    handle
    colorful
    decorative
  />
</template>
