import type { StageDocument } from '@remakelive/stage-engine';
import { styledAlert, winnerType, type AlertKind, type AlertSettings, type StyledAlert } from './settings.ts';

import meshes from '@tiktools/stage-gifts/gifts.json';
import component from './gift.sfc?raw';

const objects = { gift: 'rose', follow: 'heart', chat: 'bubble', winner: 'coin' } as const;
export function starter(kind: AlertKind) {
  const object = objects[kind];
  return component.replace('__OBJECT__', object).replace('__MESH__', meshes[object]);
}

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
