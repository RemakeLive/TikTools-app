<script setup lang="ts">
import { shallowRef, useTemplateRef } from 'vue';
import type { DemoLocale } from '../scenarios.ts';
import type { StyledAlert } from './settings.ts';
import AlertCard from './AlertCard.vue';
import styles from './card.css?inline';

defineProps<{ alert: StyledAlert; locale: DemoLocale; title: string }>();
const frame = useTemplateRef<HTMLIFrameElement>('frame');
const output = shallowRef<HTMLElement>();
// A nested sandbox inherits the opaque origin of its ancestors. In that case
// render the same Vue component locally without opening up the sandbox.
const inline = shallowRef(window.origin === 'null');
// A script-free display document. Vue sends only DOM nodes to its body.
const html = `<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'"><body class="demo-output"></body>`;
function attach() {
  const doc = frame.value?.contentDocument;
  if (!doc) {
    inline.value = true;
    return;
  }
  const sheet = doc.createElement('style');
  sheet.textContent = styles;
  doc.head.append(sheet);
  output.value = doc.body;
}
</script>

<template>
  <AlertCard v-if="inline" :alert="alert" :locale="locale" />
  <iframe
    v-else ref="frame" :title="title" class="demo-stage-output" sandbox="allow-same-origin"
    :srcdoc="html" @load="attach"
  />
  <Teleport v-if="output" :to="output">
    <AlertCard :alert="alert" :locale="locale" />
  </Teleport>
</template>
