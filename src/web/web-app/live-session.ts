import type { LiveRelaySession } from '@demo/runtime/live-relay.ts';

export interface LiveSessionController {
  connect(
    open: (isCurrent: () => boolean) => Promise<LiveRelaySession>,
    onClosed: () => void,
  ): Promise<boolean>;
  disconnect(): void;
}

/** Owns one LIVE relay session and ignores connects that finish after disconnect. */
export function createLiveSessionController(): LiveSessionController {
  let generation = 0;
  let session: LiveRelaySession | undefined;

  function disconnect(): void {
    generation += 1;
    session?.setCloseHandler(null);
    session?.close();
    session = undefined;
  }

  return {
    async connect(open, onClosed) {
      const mine = ++generation;
      session?.setCloseHandler(null);
      session?.close();
      session = undefined;
      const next = await open(() => mine === generation);
      if (mine !== generation) {
        next.close();
        return false;
      }
      session = next;
      next.setCloseHandler(() => {
        if (session !== next) return;
        generation += 1;
        session = undefined;
        onClosed();
      });
      return true;
    },
    disconnect,
  };
}
