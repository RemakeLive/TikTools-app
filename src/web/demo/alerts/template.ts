import type { StageDocument } from '@remakelive/stage-engine';
import type { StyledAlert } from './settings.ts';

// Event data stays in props, never interpolated into the SFC source.
export function project(source: string, alert: StyledAlert, label: string): StageDocument {
  return {
    version: 1, name: 'Stage Alerts', width: 800, height: 450,
    components: { Alert: { source } },
    scenes: [{
      id: alert.kind, start: 'load', duration: null,
      layers: [{ id: 'alert', component: 'Alert', props: { text: alert.text, kind: label, event: alert.kind } }],
    }],
  };
}

// Editable, network-free SFC. Even this example only runs on explicit request.
export const starterSource = `<script setup>
defineProps({ kind: String, text: String })
</script>

<template>
  <article>
    <small>{{ kind }}</small>
    <strong>{{ text }}</strong>
  </article>
</template>

<style scoped>
article {
  margin: 160px auto 0;
  width: fit-content;
  padding: 26px 44px;
  border-left: 8px solid #ff5374;
  border-radius: 16px;
  background: #201729;
  color: white;
  font: 36px/1.3 system-ui;
}
small {
  display: block;
  color: #ff92a8;
  font-size: 22px;
}
</style>`;
