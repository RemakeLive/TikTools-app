import type { ControlClient } from '@/shared/api/control-client.ts';
import type { LiveChannel } from '@/types.ts';

export interface LiveChannelsPage {
  rooms: LiveChannel[];
  nextOffset?: number;
  fetchedAt: number;
  source: string;
}

/** The session owner supplies the transport. Provider credentials stay outside the query. */
export type DiscoverLiveChannels = (
  query: { keyword: string; offset: number; limit: number },
  signal: AbortSignal,
) => Promise<LiveChannelsPage>;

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
