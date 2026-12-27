import type { ControlClient } from '@/shared/api/control-client.ts';
import type { LiveChannel } from '@/types.ts';

export interface LiveChannelsPage {
  rooms: LiveChannel[];
  nextOffset?: number;
  fetchedAt: number;
  source: string;
}

export function fetchLiveChannels(
  client: ControlClient,
  request: { keyword: string; offset: number; limit: number; sessionCookie?: string },
  signal?: AbortSignal,
): Promise<LiveChannelsPage> {
  return client.call<LiveChannelsPage>('live.channels', {
    keyword: request.keyword || undefined,
    offset: request.offset || undefined,
    limit: request.limit,
    ...(client.desktopOwner && request.sessionCookie ? { sessionCookie: request.sessionCookie } : {}),
  }, { signal });
}
