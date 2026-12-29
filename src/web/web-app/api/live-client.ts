import { isPlainRecord } from '@/shared/api/control-wire.ts';
import type { LivePlatform } from './discovery.ts';
import { WebBackendError, type WebBackendClient } from './backend-client.ts';

interface Sender {
  uniqueId: string;
  nickname: string;
}

export type WebLiveEvent = { msgId: string; isHistory: false } & (
  | { type: 'roomUser'; viewerCount: number }
  | ({ user: Sender } & (
    | { type: 'chat'; comment: string }
    | { type: 'gift'; giftName: string; giftAmount?: string; comment?: string; repeatCount: number; streakable: boolean; repeatEnd: boolean }
    | { type: 'redemption'; status: 'pending' | 'accepted' | 'rejected'; cost: number; rewardTitle: string; comment: string }
    | { type: 'subscription'; subscriptionKind: 'new' | 'renewal' | 'gifts'; months?: number; memberCount: number; gifted: boolean }
    | { type: 'like'; likeCount: number }
    | { type: 'member' }
    | { type: 'social'; action: 1 | 3 }
  ))
);

function count(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : fallback;
}

export function readObservation(value: unknown, platform: LivePlatform = 'tiktok'): WebLiveEvent | undefined {
  if (!isPlainRecord(value) || value.isHistory !== false || typeof value.msgId !== 'string'
    || !value.msgId || value.msgId === '0') return;
  const identity = { msgId: value.msgId, isHistory: false } as const;
  if (value.type === 'roomUser') return { ...identity, type: 'roomUser', viewerCount: count(value.viewerCount) };
  if (!isPlainRecord(value.user) || typeof value.user.uniqueId !== 'string' || !value.user.uniqueId) return;
  const uniqueId = value.user.uniqueId;
  const user = { uniqueId, nickname: typeof value.user.nickname === 'string' ? value.user.nickname : uniqueId };
  const actor = { ...identity, user };
  switch (value.type) {
    case 'chat':
      if (typeof value.comment === 'string') return { ...actor, type: 'chat', comment: value.comment };
      break;
    case 'redemption': {
      const { status, rewardTitle, cost, comment } = value;
      if (platform !== 'kick' || (status !== 'accepted' && status !== 'pending' && status !== 'rejected')
        || typeof rewardTitle !== 'string' || !rewardTitle.trim() || rewardTitle.length > 256
        || typeof comment !== 'string' || comment.length > 2048 || count(cost, -1) < 0) return;
      return { ...actor, type: 'redemption', status, cost: count(cost), rewardTitle, comment };
    }
    case 'subscription': {
      if (platform !== 'kick') return;
      const { subscriptionKind } = value;
      if (subscriptionKind === 'gifts' && count(value.memberCount)) {
        return { ...actor, type: 'subscription', subscriptionKind, gifted: true, memberCount: count(value.memberCount) };
      }
      if ((subscriptionKind === 'new' || subscriptionKind === 'renewal') && count(value.months)) {
        return { ...actor, type: 'subscription', subscriptionKind, gifted: false, memberCount: 1, months: count(value.months) };
      }
      return;
    }
    case 'gift':
      if (platform === 'kick' && value.giftAmount !== undefined) {
        if (typeof value.giftName !== 'string' || !value.giftName.trim() || typeof value.giftAmount !== 'string'
          || !/^[1-9]\d{0,19}$/.test(value.giftAmount)) return;
        const comment = typeof value.comment === 'string' && value.comment.length <= 2048 ? value.comment : '';
        return { ...actor, type: 'gift', giftName: value.giftName, giftAmount: value.giftAmount, comment,
          repeatCount: 1, streakable: false, repeatEnd: true };
      }
      if (typeof value.giftName === 'string') return {
        ...actor, type: 'gift', giftName: value.giftName, repeatCount: count(value.repeatCount, 1),
        streakable: value.streakable === true, repeatEnd: value.repeatEnd === true,
      };
      break;
    case 'social':
      if (value.action === 1 || value.action === 3) return { ...actor, type: 'social', action: value.action };
      break;
    case 'like': return { ...actor, type: 'like', likeCount: count(value.likeCount, 1) };
    case 'member': return { ...actor, type: 'member' };
  }
}

export interface WebLiveSession {
  close(): void;
  setCloseHandler(handler: ((reason?: string) => void) | null): void;
}

const idleLimitMs = 45_000;
const maxLineLength = 64 * 1024;

async function* frames(body: ReadableStream<Uint8Array>) {
  const reader = body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let buffer = '';
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) return;
      buffer += decoder.decode(value, { stream: true });
      let boundary: number;
      while ((boundary = buffer.indexOf('\n')) !== -1) {
        if (boundary > maxLineLength) throw new Error('LIVE frame too long');
        const line = buffer.slice(0, boundary);
        buffer = buffer.slice(boundary + 1);
        if (!line.trim()) continue;
        const frame: unknown = JSON.parse(line);
        if (!isPlainRecord(frame)) throw new Error('Invalid LIVE frame');
        yield frame;
      }
      if (buffer.length > maxLineLength) throw new Error('LIVE frame too long');
    }
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}

const kickIdentity = /^kick:[1-9]\d{0,19}$/;

function validKickEvent(event: WebLiveEvent): boolean {
  if (event.type === 'roomUser' || !kickIdentity.test(event.user.uniqueId)) return false;
  return event.type === 'chat' || event.type === 'gift' || event.type === 'redemption'
    || event.type === 'subscription' || (event.type === 'social' && event.action === 1);
}

/** Credentials travel only in the authenticated request to the account backend. */
export async function connectWebLive(
  client: WebBackendClient,
  uniqueId: string,
  signal: AbortSignal,
  onRoom: (room: string) => void,
  receive: (room: string, event: WebLiveEvent) => void,
  platform: LivePlatform = 'tiktok',
): Promise<WebLiveSession> {
  if (!client.sessionToken) throw new WebBackendError(401, 'Sign in first');
  const controller = new AbortController();
  const close = () => controller.abort();
  const combined = AbortSignal.any([controller.signal, signal]);
  let timer = setTimeout(close, idleLimitMs);
  let handler: ((reason?: string) => void) | null = null;
  let closed = false;
  let reason: string | undefined;
  const stop = () => {
    clearTimeout(timer);
    close();
    closed = true;
    handler?.(reason);
  };
  try {
    const response = await fetch(client.origin + (platform === 'kick' ? '/v1/live/kick' : '/v1/live/tiktok'), {
      method: 'POST', redirect: 'error', credentials: 'omit', cache: 'no-store', signal: combined,
      headers: { authorization: 'Bearer ' + client.sessionToken, 'content-type': 'application/json' },
      body: JSON.stringify({ uniqueId }),
    });
    if (!response.ok || !response.body || !response.headers.get('content-type')?.startsWith('application/x-ndjson')) {
      throw new WebBackendError(response.status, 'LIVE unavailable');
    }
    const stream = frames(response.body);
    const first = (await stream.next()).value;
    if (!first || first.type !== 'connected' || typeof first.roomId !== 'string' || !first.roomId) {
      throw new Error('Missing LIVE session');
    }
    combined.throwIfAborted();
    const room = first.roomId;
    if ((platform === 'kick') !== kickIdentity.test(room)) throw new Error('Unexpected LIVE provider');
    clearTimeout(timer);
    timer = setTimeout(close, idleLimitMs);
    onRoom(room);
    async function listen() {
      for await (const frame of stream) {
        if (combined.aborted) break;
        if (frame.type === 'closed') {
          if (typeof frame.reason === 'string') reason = frame.reason;
          break;
        }
        clearTimeout(timer);
        timer = setTimeout(close, idleLimitMs);
        if (frame.type !== 'event') continue;
        const event = readObservation(frame.event, platform);
        if (event && (platform !== 'kick' || validKickEvent(event))) receive(room, event);
      }
    }
    void listen().then(stop, stop);
    return {
      close,
      setCloseHandler(callback) {
        handler = callback;
        if (closed) handler?.(reason);
      },
    };
  } catch (error) {
    stop();
    throw error;
  }
}
