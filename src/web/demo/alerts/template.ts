import type { StageDocument } from '@remakelive/stage-engine';
import { styledAlert, winnerType, type AlertKind, type AlertSettings, type StyledAlert } from './settings.ts';

export const starter = `<script setup>
defineProps({ text: String, kind: String })
</script>

<template>
  <main>
    <article>
      <small>{{ kind }}</small>
      <strong>{{ text }}</strong>
    </article>
  </main>
</template>

<style scoped>
main {
  height: 100vh;
  display: grid;
  place-items: center;
  font: 32px system-ui;
}
article {
  padding: 28px 44px;
  border-radius: 24px;
  color: white;
  background: linear-gradient(115deg, #752449, #2c172f);
  border: 2px solid #ef829d;
  box-shadow: 0 12px 35px #0005;
}
small {
  display: block;
  color: #ffacc5;
  font-size: 18px;
  margin-bottom: 6px;
}
</style>`;

export function sample(settings: AlertSettings, kind: AlertKind) {
  const event = kind === 'winner'
    ? { type: winnerType, data: { winnerId: 'Luna', winnerScore: 42 } }
    : { type: 'live.' + kind, user: { nickname: 'Luna' }, data: { giftName: 'Rose', comment: 'Hello!' } };
  return styledAlert(settings, { id: 'sample-' + kind, ...event }, true);
}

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
