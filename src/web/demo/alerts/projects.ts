import type { Json, StageDocument } from '@remakelive/stage-engine';
import type { OverlaySignal } from '@tiktools/overlay-sdk';
import { shallowReactive } from 'vue';
import { alertFromSignal, styledAlert, winnerType, type AlertKind, type AlertSettings, type StyledAlert } from './settings.ts';
import { sampleAlert } from '@tiktools/stage-alerts';
import { alertProject } from '@tiktools/stage-alerts/visual';
import { stageOutput } from './output.ts';

export type Example = 'overlay' | 'animation' | 'webgl';
export type Cue = { type: 'signal'; name: string; data: Record<string, string | number> } | { type: 'preview'; scene: string; data: Json };

export type ProjectFrame = { id: string; scene: StageDocument; cue: Cue; alert?: StyledAlert };
type ProjectOutput = (frame: ProjectFrame) => void;
function createProject(projectOutput: ProjectOutput | undefined, id: string, settings: AlertSettings, label: string, kind?: AlertKind, example?: Example) {
  const alert = kind && sampleAlert(settings, kind);
  const scene = kind && alertProject(settings, kind, label);
  let port: MessagePort | undefined;
  let channel: BroadcastChannel | undefined;
  let version = 0;
  let selection: { scene?: string; layer?: string | null } | undefined;
  const item = shallowReactive({
    id, label, example, kind, document: scene,
    listening: false, component: '', ready: false, error: '',
  });
  function send(cue: Cue, value?: StyledAlert) {
    // A preview originates in Studio. Only the output players need a copy.
    if (cue.type === 'signal') port?.postMessage(cue);
    channel?.postMessage(cue);
    if (item.document && (cue.type === 'preview' || item.document.scenes.some(scene =>
      typeof scene.start === 'object' && scene.start?.signal === cue.name))) {
      projectOutput?.({ id, scene: item.document, cue, alert: value });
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
    if (item.document) channel?.postMessage({ type: 'project', version, document: item.document });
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
        if (data?.type === 'preview' && data.scene === selection?.scene
          && item.document?.scenes.some(scene => scene.id === data.scene)) {
          send({ type: 'preview', scene: data.scene, data: data.data });
          return;
        }
        if (data?.type !== 'project') return;
        selection = data.selection;
        // Selection changes also publish a snapshot. Keep the active player
        // and its animation clock when the compiled document is unchanged.
        const changed = !(channel || projectOutput) || JSON.stringify(data.document) !== JSON.stringify(item.document);
        if (changed) {
          version++;
          item.document = data.document;
          snapshot();
        }
        item.component = data.component ?? '';
        item.ready = true;
      };
      target.postMessage({ type: 'stage:project:v1', document: item.document, example, locale, selection }, '*', [connection.port2]);
    },
    detach,
    test() {
      const selected = item.document?.scenes.find(scene => scene.id === selection?.scene);
      const start = selected?.start;
      if (!alert || !start || typeof start !== 'object' || start.signal !== alert.kind) {
        port?.postMessage({ type: 'test', mirror: true });
        return;
      }
      send({ type: 'signal', name: alert.kind, data: {
        name: 'Luna', gift: 'Rose', count: 1, message: 'Hello!', text: alert.text,
      } }, { ...alert, sound: window !== parent, document: id });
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
    action(value: StyledAlert, manual: boolean) {
      if (manual) send({ type: 'signal', name: value.kind, data: { text: value.text } }, value);
      else output.action(value, id);
    },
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
    action(alert: StyledAlert, manual = false) {
      const entry = list.find(project => project.item.id === alert.document);
      if (!entry) return false;
      entry.action(alert, manual);
      return true;
    },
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
