import type { StageDocument } from '@remakelive/stage-engine';
import type { OverlaySignal } from '@tiktools/overlay-sdk';
import { shallowReactive } from 'vue';
import { alertFromSignal, styledAlert, winnerType, type AlertKind, type AlertSettings, type StyledAlert } from './settings.ts';
import { project, starter, sample } from './template.ts';
import { stageOutput } from './output.ts';

export type Example = 'overlay' | 'animation' | 'webgl';
export type Cue = { type: 'signal'; name: string; data: Record<string, string | number> } | { type: 'test' };

type ProjectOutput = (scene: StageDocument, cue: Cue, alert?: StyledAlert) => void;
function createProject(projectOutput: ProjectOutput | undefined, id: string, settings: AlertSettings, label: string, kind?: AlertKind, example?: Example) {
  const alert = kind && sample(settings, kind);
  const scene: StageDocument | undefined = alert && project(starter(alert.kind), alert, label);
  if (scene && alert) {
    scene.name = label;
    const first = scene.scenes[0];
    if (!first?.layers[0]) throw new Error('Missing alert layer');
    first.start = { signal: alert.kind };
    first.duration = alert.durationMs;
    first.layers[0].props = { kind: label, event: alert.kind, text: { $from: 'text', default: alert.text } };
  }
  let port: MessagePort | undefined;
  let channel: BroadcastChannel | undefined;
  const item = shallowReactive({
    id, label, example, kind, document: scene,
    listening: false, component: '', ready: false, error: '',
  });
  function send(cue: Cue, value?: StyledAlert) {
    port?.postMessage(cue);
    channel?.postMessage(cue);
    if (item.document && (cue.type === 'test' || item.document.scenes.some(scene =>
      typeof scene.start === 'object' && scene.start?.signal === cue.name))) {
      projectOutput?.(item.document, cue, value);
    }
  }
  const pending = new Map<string, OverlaySignal>();
  const output = stageOutput(alert => {
    if (!item.listening) return false;
    const data = pending.get(alert.eventId)?.data;
    send({ type: 'signal', name: alert.kind, data: { ...data, text: alert.text } }, alert);
    return true;
  });
  function snapshot() {
    if (item.document) channel?.postMessage({ type: 'project', document: item.document });
  }
  function detach() {
    port?.close();
    port = undefined;
    item.ready = false;
  }
  return {
    item,
    attach(target: Window, locale: string) {
      detach();
      item.error = '';
      const connection = new MessageChannel();
      port = connection.port1;
      port.onmessage = ({ data }) => {
        if (port !== connection.port1) return;
        if (data?.type === 'error') item.error = data.message;
        if (data?.type !== 'project') return;
        const changed = channel && JSON.stringify(data.document) !== JSON.stringify(item.document);
        item.document = data.document;
        item.component = data.component ?? '';
        item.ready = true;
        if (changed) snapshot();
      };
      target.postMessage({ type: 'stage:project:v1', document: item.document, example, locale }, '*', [connection.port2]);
    },
    detach,
    test() {
      // After replacing the template in Studio, preview the selected scene
      // instead of sending an event the new project does not handle.
      const handlesSample = item.document?.scenes.some(({ start }) =>
        start && typeof start === 'object' && start.signal === alert?.kind);
      if (!alert || !handlesSample) { send({ type: 'test' }); return; }
      send({ type: 'signal', name: alert.kind, data: { name: 'Luna', gift: 'Rose', count: 1, message: 'Hello!', text: alert.text } });
      return { ...alert, sound: window !== parent, document: id };
    },
    url() {
      if (!channel) {
        channel = new BroadcastChannel('stage-' + crypto.randomUUID());
        channel.onmessage = ({ data }) => { if (data === 'ready') snapshot(); };
      }
      return new URL('stage.html#' + channel.name, document.baseURI).href;
    },
    signal(signal: OverlaySignal) {
      if (!item.listening) return;
      const value = signal.name === 'winner'
        ? styledAlert(settings, { id: signal.id, type: winnerType, data: {
          winnerId: signal.data.name, winnerScore: signal.data.count,
        } }, true)
        : alertFromSignal(settings, signal, true);
      if (!value) {
        send({ type: 'signal', name: signal.name, data: signal.data });
        return;
      }
      pending.set(signal.id, signal);
      output.playback({ ...value, document: id });
      queueMicrotask(() => pending.delete(signal.id));
    },
    action(value: StyledAlert) { output.action(value, id); },
    stop() {
      item.listening = false;
      channel?.postMessage({ type: 'stop' });
      channel?.close();
      channel = undefined;
    },
  };
}

export function createProjects(projectOutput?: ProjectOutput) {
  const list = shallowReactive<ReturnType<typeof createProject>[]>([]);
  const state = shallowReactive({ selected: -1 });
  return {
    list, state,
    add(settings: AlertSettings, label: string, kind?: AlertKind, example?: Example) {
      const id = list.length ? 'overlay-' + (list.length + 1) : 'main';
      list.push(createProject(projectOutput, id, settings, label, kind, example));
      state.selected = list.length - 1;
    },
    signal(signal: OverlaySignal) { for (const entry of list) entry.signal(signal); },
    action(alert: StyledAlert) { for (const entry of list) entry.action(alert); },
    stop() {
      for (const entry of list) entry.stop();
    },
    reset() {
      for (const entry of list) { entry.stop(); entry.detach(); }
      list.splice(0);
      state.selected = -1;
    },
  };
}
