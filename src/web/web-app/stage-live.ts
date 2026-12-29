import { connectOverlay, type OverlaySignal } from '@tiktools/overlay-sdk';
import { alertFromSignal, messageLimit, type AlertSettings } from '@tiktools/stage-alerts';
import type { LiveEvent } from '@remakelive/ttl-live-events/types';
import type { WebLiveEvent } from './api/live-client.ts';
import { isPlainRecord } from '@/shared/api/control-wire.ts';

export const triggers = ['gift', 'follow', 'chat'] as const;
export type Trigger = typeof triggers[number];

/** Unscoped overlay signals use the scene selected when the project was saved. */
export function defaultTrigger(stage: unknown): Trigger {
  const first = isPlainRecord(stage) && Array.isArray(stage.scenes) ? stage.scenes[0] : undefined;
  return triggers.find(key => key === first?.id) ?? 'gift';
}
export interface StageSignal {
  kind: 'test' | 'alert';
  signal: Trigger;
  text: string;
}

// Keep one SDK subscription per account. Reconnecting to a room preserves its
// observation IDs. Only the final update of a gift streak may start a scene.
export function createStageFeed(receive: (signal: OverlaySignal) => void) {
  let emit: ((frame: unknown) => void) | undefined;
  const close = connectOverlay({
    subscribe(listener) {
      emit = listener;
      return () => { emit = undefined; };
    },
  }, receive);
  function push(room: string, item: LiveEvent | WebLiveEvent) {
    if (!emit || !room || !item.msgId || item.msgId === '0' || item.isHistory) return;
    if (item.type === 'gift' && item.streakable && !item.repeatEnd) return;
    if (item.type !== 'chat' && item.type !== 'gift' && !(item.type === 'social' && item.action === 1)) return;
    const type = item.type === 'social' ? 'live.follow' : 'live.' + item.type;
    const data = item.type === 'gift' ? {
      giftName: 'giftAmount' in item && item.giftAmount ? item.giftName + ' · ' + item.giftAmount + ' KICKs' : item.giftName,
      repeatCount: item.repeatCount, comment: 'comment' in item ? item.comment : '',
    }
      : item.type === 'chat' ? { comment: item.comment } : {};
    const user = { nickname: item.user.nickname, uniqueId: item.user.uniqueId };
    const id = room + '/' + type + '/' + item.msgId;
    emit({ topic: 'live.event', data: { event: { id, type, user, data } } });
  }
  return { push, close };
}

export function stageSignal(settings: AlertSettings, trigger: Trigger, live?: OverlaySignal): StageSignal | undefined {
  if (live && live.name !== trigger) return;
  const message = settings[trigger].message;
  if (!message.trim() || message.length > messageLimit || message.includes('\0')) return;
  const sample = { id: 'test', name: trigger, data: { name: 'Luna', gift: 'Rose', count: 1, message: 'Hello!' } };
  const alert = alertFromSignal(settings, live ?? sample, true);
  if (!alert || alert.text.includes('\0')) return;
  return { kind: live ? 'alert' : 'test', signal: trigger, text: alert.text };
}
