import { parseAlert, toSignal, type OverlayAlert, type OverlaySignal } from '@tiktools/overlay-sdk';
import type { InjectionKey } from 'vue';
import type { DemoLocale } from '../scenarios.ts';
import { alertCopy } from './copy.ts';

export const alertEditorKey: InjectionKey<{ open(launcher: EventTarget | null): void; installed(): boolean }> = Symbol('demo-alert-editor');
export type AlertKind = 'gift' | 'follow';
export const accents = ['mint', 'gold', 'pink'] as const;
export const durations = [2, 5, 10] as const;
export const messageLimit = 100;
type Style = typeof accents[number];
export interface AlertRule {
  enabled: boolean;
  message: string;
  seconds: typeof durations[number];
  accent: Style;
}
export type AlertSettings = Record<AlertKind, AlertRule>;
export interface StyledAlert extends OverlayAlert { kind: AlertKind; accent: Style }

export function defaultAlerts(locale: DemoLocale): AlertSettings {
  const copy = alertCopy[locale];
  return {
    gift: { enabled: true, message: copy.giftText, seconds: 5, accent: 'gold' },
    follow: { enabled: true, message: copy.followText, seconds: 5, accent: 'mint' },
  };
}

function parseRule(input: unknown): AlertRule | undefined {
  if (!input || typeof input !== 'object' || !('enabled' in input) || !('message' in input)
    || !('seconds' in input) || !('accent' in input)) return;
  const { enabled, message } = input;
  const seconds = durations.find(value => value === input.seconds);
  const accent = accents.find(value => value === input.accent);
  if (typeof enabled !== 'boolean' || typeof message !== 'string' || !message.trim()
    || message.length > messageLimit || !seconds || !accent) return;
  return { enabled, message: message.trim(), seconds, accent };
}

export function parseSettings(input: Record<string, unknown>): AlertSettings | undefined {
  const gift = parseRule(input.gift);
  const follow = parseRule(input.follow);
  if (gift && follow) return { gift, follow };
}

// Only the two display placeholders are interpreted. Plugin settings cannot
// read globals or invoke actions through the automation template engine.
export function styledAlert(settings: AlertSettings, event: unknown, preview = false): StyledAlert | undefined {
  const signal = toSignal({ topic: 'live.event', data: { event } });
  if (signal) return alertFromSignal(settings, signal, preview);
}

export function alertFromSignal(settings: AlertSettings, signal: OverlaySignal, preview = false): StyledAlert | undefined {
  if (signal.name !== 'gift' && signal.name !== 'follow') return;
  const kind = signal.name;
  const rule = settings[kind];
  if (!preview && !rule.enabled) return;
  const text = rule.message.replace(/\{(name|gift)\}/g, token =>
    token === '{name}' ? signal.data.name : kind === 'gift' ? signal.data.gift : token);
  const alert = parseAlert({ eventId: signal.id, text, durationMs: rule.seconds * 1000, document: '' });
  if (alert) return { ...alert, kind, accent: rule.accent };
}
