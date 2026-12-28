import { accents, defaults, durations, parseSettings, type AlertSettings } from '@tiktools/stage-alerts';
import { isPlainRecord } from '@/shared/api/control-wire.ts';
import { triggers } from './stage-live.ts';
import { captionProject } from './stage-target.ts';

// This renderer owns exactly three text layers per scene. Never interpret markup,
// URLs, asset references or unknown component names from another editor.
export function captionDocument(input: AlertSettings) {
  const settings = parseSettings(input);
  if (!settings || !captionProject.test(settings.document)) throw Error('Invalid caption');
  return {
    schema: 'overlay/v1', local_id: settings.document,
    stage: {
      version: 1, width: 640, height: 180,
      scenes: triggers.map(id => ({
        id,
        layers: [
          { id: 'message', component: 'label', text: settings[id].message },
          { id: 'accent', component: 'caption-accent', text: settings[id].accent },
          { id: 'duration', component: 'caption-seconds', text: String(settings[id].seconds) },
        ],
      })),
    },
  };
}

function fields(value: unknown, keys: string[]): value is Record<string, unknown> {
  return isPlainRecord(value) && Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
}

function layer(item: unknown, id: string, component: string) {
  if (fields(item, ['id', 'component', 'text']) && item.id === id && item.component === component
    && typeof item.text === 'string') return item.text;
}

export function readCaption(document: unknown, id: string) {
  if (!captionProject.test(id) || !fields(document, ['schema', 'local_id', 'stage'])
    || document.schema !== 'overlay/v1' || document.local_id !== id) return;
  const stage = document.stage;
  if (!fields(stage, ['version', 'width', 'height', 'scenes']) || stage.version !== 1
    || stage.width !== 640 || stage.height !== 180 || !Array.isArray(stage.scenes)
    || stage.scenes.length !== triggers.length) return;
  const settings = defaults();
  settings.document = id;
  const seen = new Set<string>();
  for (const scene of stage.scenes) {
    if (!fields(scene, ['id', 'layers']) || !Array.isArray(scene.layers) || scene.layers.length !== 3) return;
    const kind = triggers.find(key => key === scene.id);
    if (!kind || seen.has(kind)) return;
    seen.add(kind);
    const message = layer(scene.layers[0], 'message', 'label');
    const accent = layer(scene.layers[1], 'accent', 'caption-accent');
    const seconds = layer(scene.layers[2], 'duration', 'caption-seconds');
    const color = accents.find(value => value === accent);
    const duration = durations.find(value => String(value) === seconds);
    if (!message || message.includes('\0') || !color || !duration) return;
    settings[kind] = { ...settings[kind], message, accent: color, seconds: duration, badge: false, effect: 'none' };
  }
  return parseSettings(settings);
}
