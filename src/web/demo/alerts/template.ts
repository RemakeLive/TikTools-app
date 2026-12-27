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
