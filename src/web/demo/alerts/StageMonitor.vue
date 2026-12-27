<script setup lang="ts">
import { onBeforeUnmount, onMounted, useTemplateRef, watch } from 'vue';
import type { ProjectFrame } from './projects.ts';
import { createProjection } from './projection.ts';

const props = defineProps<{ frame: ProjectFrame }>();
const container = useTemplateRef<HTMLDivElement>('container');
let projection: ReturnType<typeof createProjection> | undefined;

onMounted(() => {
  if (!container.value) return;
  projection = createProjection(container.value);
  watch(() => props.frame, frame => projection?.send(frame.scene, frame.cue), { immediate: true });
});
onBeforeUnmount(() => projection?.close());
</script>

<template>
  <div ref="container" />
</template>
