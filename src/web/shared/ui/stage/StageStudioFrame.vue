<script setup lang="ts">
const props = defineProps<{ base?: string }>();
const emit = defineEmits<{ attach: [target: Window] }>();
const studio = new URL('index.html?embed=1&examples=0', new URL(props.base ?? 'studio/', document.baseURI)).href;

function attach(event: Event) {
  const frame = event.target;
  if (frame instanceof HTMLIFrameElement && frame.contentWindow) emit('attach', frame.contentWindow);
}
</script>

<template>
  <iframe
    title="Stage Engine" sandbox="allow-scripts allow-downloads"
    referrerpolicy="no-referrer" :src="studio" @load="attach"
  />
</template>
