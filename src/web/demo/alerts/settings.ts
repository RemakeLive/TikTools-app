import { defaults, type AlertSettings } from '@tiktools/stage-alerts';
import type { InjectionKey } from 'vue';
import type { DemoLocale } from '../scenarios.ts';
import { alertCopy } from './copy.ts';

export { accents, alertFromSignal, durations, effects, fromAction, importImage, positions, sizes, volumes, winnerType, kinds, messageLimit, parseSettings, playStage, styledAlert,
  type AlertKind, type AlertSettings, type StyledAlert } from '@tiktools/stage-alerts';

export const alertEditorKey: InjectionKey<{ open(launcher: EventTarget | null): void; installed(): boolean }> = Symbol('demo-alert-editor');

export function defaultAlerts(locale: DemoLocale): AlertSettings {
  const copy = alertCopy[locale];
  return defaults(copy.giftText, copy.followText);
}
