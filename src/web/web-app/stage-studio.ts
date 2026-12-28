import type { StageDocument } from '@remakelive/stage-engine';
import { accents, durations, sampleAlert, type AlertSettings } from '@tiktools/stage-alerts';
import { alertProject } from '@tiktools/stage-alerts/visual';
import { isPlainRecord } from '@/shared/api/control-wire.ts';
import type { Trigger } from './stage-live.ts';
import { captionProject } from './stage-target.ts';
import captionCss from './caption-output.css?raw';

// Only static markup enters the component. Text, including a pasted template,
// is a signal fallback and never becomes part of the source.
const caption = `<script setup>
defineProps({ text: String, kind: String, event: String, accent: String })
</script>
<template>
  <article :data-caption="event" :data-accent="accent">
    <span>{{ kind }}</span><strong>{{ text }}</strong>
  </article>
</template>
<style>${captionCss}</style>`;

export function studioProject(settings: AlertSettings, kind: Trigger, label: string): StageDocument {
  if (!captionProject.test(settings.document)) return alertProject(settings, kind, label);
  const alert = sampleAlert(settings, kind);
  if (!alert) throw Error('Invalid caption');
  return {
    version: 1, name: label, width: 640, height: 180,
    components: { Caption: { source: caption } },
    scenes: [{
      id: kind, start: { signal: kind }, duration: alert.durationMs,
      layers: [{
        id: 'alert', component: 'Caption', props: {
          event: kind, kind: label, accent: alert.accent,
          text: { $from: 'text', default: alert.text },
        },
      }],
    }],
  };
}

// Import two portable values from the original scene only. Never adopt the
// studio's code, assets, signal bindings or any data from another layer.
export function studioStyle(document: unknown, kind: Trigger) {
  if (!isPlainRecord(document) || document.version !== 1 || !Array.isArray(document.scenes)) return;
  const scene = document.scenes.find(row => isPlainRecord(row) && row.id === kind);
  if (!isPlainRecord(scene) || !isPlainRecord(scene.start) || scene.start.signal !== kind
    || !Array.isArray(scene.layers)) return;
  const layer = scene.layers.find(row => isPlainRecord(row) && row.id === 'alert');
  if (!isPlainRecord(layer) || !isPlainRecord(layer.props)) return;
  const color = layer.props.accent;
  const accent = accents.find(value => value === color);
  const seconds = durations.find(value => value * 1000 === scene.duration);
  if (accent && seconds) return { accent, seconds };
}
