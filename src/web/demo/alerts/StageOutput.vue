<script setup lang="ts">
import { shallowRef, useTemplateRef, watchPostEffect } from 'vue';
import { alertStyles, createDisplay } from '@tiktools/stage-alerts/visual';
import type { DemoLocale } from '../scenarios.ts';
import type { StyledAlert } from './settings.ts';
import { alertCopy } from './copy.ts';

const props = defineProps<{ alert: StyledAlert; locale: DemoLocale; title: string }>();
const frame = useTemplateRef<HTMLIFrameElement>('frame');
const fallback = useTemplateRef<HTMLDivElement>('fallback');
const output = shallowRef<HTMLElement>();
// Nested opaque frames cannot reach a child document. Keep the sandbox intact.
const inline = shallowRef(window.origin === 'null');
const html = `<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'"><body></body>`;
function attach() {
  const doc = frame.value?.contentDocument;
  if (!doc) inline.value = true;
  else output.value = doc.body;
}
watchPostEffect(cleanup => {
  const node = inline.value ? fallback.value : output.value;
  if (!node) return;
  const sheet = node.ownerDocument.createElement('style');
  sheet.textContent = alertStyles;
  node.ownerDocument.head.append(sheet);
  const display = createDisplay(node);
  display.show(props.alert, alertCopy[props.locale][props.alert.kind]);
  // Still cards have no animation clock to hide them at the end of the action.
  const expiry = setTimeout(() => display.clear(), props.alert.durationMs);
  cleanup(() => {
    clearTimeout(expiry);
    display.clear();
    sheet.remove();
  });
});
</script>

<template>
  <div v-if="inline" ref="fallback" />
  <iframe
    v-else ref="frame" :title="title" class="demo-stage-output" sandbox="allow-same-origin"
    :srcdoc="html" @load="attach"
  />
</template>
