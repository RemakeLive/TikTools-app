<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, useTemplateRef } from 'vue';
import type { LocalPluginHostView } from '@/entities/plugin/lib/local-plugin-host-view.ts';

const props = defineProps<{ preview: LocalPluginHostView }>();
const mount = useTemplateRef('mount');
const failed = ref(false);
let cleanup: (() => void) | undefined;

onMounted(() => {
  const root = mount.value;
  if (!root) return;
  try {
    cleanup = props.preview.mount(root);
  } catch {
    failed.value = true;
  }
});
onBeforeUnmount(() => cleanup?.());
</script>

<template>
  <p v-if="failed" role="status">Local plugin preview unavailable.</p>
  <div v-else ref="mount" data-testid="local-plugin-host-view" />
</template>
