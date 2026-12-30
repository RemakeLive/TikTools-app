import { handleQuery, includesSearchText } from '@/shared/lib/search-text.ts';
import type { DiscoverLiveChannels } from '@/entities/live-room/api/live-rooms-api.ts';
import { ControlCallError } from '@/shared/api/control-client.ts';
import { isPlainRecord } from '@/shared/api/control-wire.ts';
import type { LiveChannel } from '@/types.ts';
import { WebBackendError, type WebBackendClient } from './backend-client.ts';

export const KICK_PROVIDER_ID = 'org.remakelive.kick';
export type LivePlatform = 'tiktok' | 'kick';
export function validKickHandle(value: unknown): value is string {
  return typeof value === 'string' && /^[a-z0-9_-]{1,25}$/.test(value);
}

export function validLiveHandle(handle: string, origin: string): boolean {
  if (handle === 'local-test') return new URL(origin).hostname === '127.0.0.1';
  return /^[a-zA-Z0-9._]{1,24}$/.test(handle) && !handle.endsWith('.');
}

function invalidPage(): never {
  throw new WebBackendError(200, 'Unexpected LIVE discovery response.');
}

function readRoom(value: unknown, origin: string): LiveChannel {
  if (!isPlainRecord(value)) return invalidPage();
  const { uniqueId, roomId, nickname, title, viewers } = value;
  if (typeof uniqueId !== 'string' || !validLiveHandle(uniqueId, origin)
    || typeof roomId !== 'string' || !/^[1-9]\d{0,19}$/.test(roomId)
    || typeof nickname !== 'string' || typeof title !== 'string'
    || typeof viewers !== 'number' || !Number.isSafeInteger(viewers) || viewers < 0) return invalidPage();
  return { uniqueId, roomId, nickname, title, viewers };
}

function kickRooms(value: unknown, keyword: string, offset: number, limit: number) {
  if (!isPlainRecord(value) || !Array.isArray(value.channels) || value.channels.length > 25) return invalidPage();
  const needle = handleQuery(keyword);
  const rooms = value.channels.map((channel: unknown): LiveChannel => {
    if (!isPlainRecord(channel)) return invalidPage();
    const { uniqueId, nickname, viewerCount } = channel;
    if (!validKickHandle(uniqueId) || typeof nickname !== 'string' || typeof viewerCount !== 'number'
      || !Number.isSafeInteger(viewerCount) || viewerCount < 0) return invalidPage();
    // The directory is a snapshot. Only the stream handshake can establish a broadcaster ID.
    return { uniqueId, nickname, viewers: viewerCount, title: '', roomId: '' };
  }).filter(room => includesSearchText(needle, room.uniqueId, room.nickname));
  return {
    rooms: rooms.slice(offset, offset + limit),
    nextOffset: offset + limit < rooms.length ? offset + limit : undefined,
    source: 'kick', fetchedAt: Date.now(),
  };
}

/** Adapt account-scoped public discovery to the same explorer used by the desktop host. */
export function webLiveDiscovery(client: WebBackendClient, platform: () => LivePlatform = () => 'tiktok'): DiscoverLiveChannels {
  return async ({ keyword, offset, limit }, signal) => {
    let payload: unknown;
    try {
      if (platform() === 'kick') return kickRooms(await client.kickFeed(signal), keyword, offset, limit);
      payload = await client.searchLiveChannels(keyword, offset, signal);
    } catch (error) {
      if (error instanceof WebBackendError && error.status === 429) {
        throw new ControlCallError('rate_limited', 'LIVE search limit reached.');
      }
      throw error;
    }
    if (!isPlainRecord(payload) || !Array.isArray(payload.rooms) || payload.rooms.length > limit) return invalidPage();
    const nextOffset = payload.nextOffset ?? undefined;
    if (nextOffset !== undefined && (typeof nextOffset !== 'number' || !Number.isSafeInteger(nextOffset)
      || nextOffset <= offset || nextOffset > 60)) return invalidPage();
    return {
      rooms: payload.rooms.map((room: unknown) => readRoom(room, client.origin)),
      nextOffset, source: 'tiktok', fetchedAt: Date.now(),
    };
  };
}
