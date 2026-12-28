import type { WebLiveSession } from './api/live-client.ts';

export interface LiveSessionController {
  connect(
    open: (isCurrent: () => boolean, signal: AbortSignal) => Promise<WebLiveSession>,
    onClosed: (reason?: string) => void,
  ): Promise<boolean>;
  disconnect(): void;
}

export function createLiveSessionController(): LiveSessionController {
  let current: AbortController | undefined;
  let session: WebLiveSession | undefined;
  function disconnect(): void {
    session?.setCloseHandler(null);
    current?.abort();
    current = undefined;
    session?.close();
    session = undefined;
  }
  return {
    async connect(open, onClosed) {
      disconnect();
      const attempt = new AbortController();
      current = attempt;
      const active = () => current === attempt;
      try {
        const next = await open(active, attempt.signal);
        if (!active()) {
          next.close();
          return false;
        }
        session = next;
        next.setCloseHandler(reason => {
          if (!active()) return;
          disconnect();
          onClosed(reason);
        });
        return active();
      } catch (error) {
        if (!active()) return false;
        disconnect();
        throw error;
      }
    },
    disconnect,
  };
}
