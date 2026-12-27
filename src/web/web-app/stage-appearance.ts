import { defaults, kinds, parseSettings, type AlertSettings } from '@tiktools/stage-alerts';
import { isPlainRecord } from '@/shared/api/control-wire.ts';

// The opaque preview needs only the selected visual properties, never the
// document, other messages, account credentials or browser-source URL.
export function appearance(settings: AlertSettings, signal: unknown) {
  const kind = kinds.find(value => value === signal);
  if (!kind) return;
  const { accent, badge, effect, seconds } = settings[kind];
  return { accent, badge, effect, seconds };
}

export function previewSettings(kind: unknown, style: unknown) {
  const key = kinds.find(value => value === kind);
  if (!key) return;
  const settings = defaults();
  if (style === undefined) return settings;
  if (!isPlainRecord(style)) return;
  const { accent, badge, effect, seconds } = style;
  return parseSettings({ ...settings, [key]: { ...settings[key], accent, badge, effect, seconds } });
}
