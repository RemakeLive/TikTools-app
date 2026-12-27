import type { LiveEvent } from '@remakelive/ttl-live-events/types';
import { openLiveRelay, type LiveRelaySession } from '@demo/runtime/live-relay.ts';
import { liveRelayOrigin } from '../origins.ts';

export interface WebLiveEvent {
  readonly kind: string;
  readonly text: string;
}

export async function connectWebLive(
  uniqueId: string,
  onEvents: (events: WebLiveEvent[]) => void,
  onObservation: (room: string, event: LiveEvent) => void,
): Promise<LiveRelaySession> {
  return openLiveRelay(uniqueId, liveRelayOrigin(), {
    onEvents: (events, room) => {
      for (const event of events) onObservation(room, event);
      onEvents(events.map((event) => ({
        kind: event.type,
        text: event.type === 'chat' ? event.comment : event.type,
      })));
    },
  });
}
