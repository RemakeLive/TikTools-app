import { WebBackendError } from './api/backend-client.ts';
import type { WebLiveSession } from './api/live-client.ts';

export interface LiveSessionController {
  connect(
    open: (isCurrent: () => boolean, signal: AbortSignal) => Promise<WebLiveSession>,
    onClosed: (reason?: string) => void,
    onRetry?: () => boolean,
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
    async connect(open, onClosed, onRetry) {
      disconnect();
      const attempt = new AbortController();
      current = attempt;
      const active = () => current === attempt;
      const delays = [1000, 3000, 8000];
      let retries = 0;
      let lastOpen = Date.now();
      function ended(reason?: string) {
        if (!active()) return;
        if (session && Date.now() - lastOpen > 60_000) retries = 0;
        session?.setCloseHandler(null);
        session = undefined;
        const delay = delays[retries++];
        if (onRetry && delay !== undefined && (!reason || reason === 'interrupted' || reason === 'timeout') && onRetry()) {
          const timer = setTimeout(() => {
            attempt.signal.removeEventListener('abort', cancel);
            if (!active()) return;
            if (onRetry()) void start(true);
            else {
              disconnect();
              onClosed(reason);
            }
          }, delay);
          const cancel = () => clearTimeout(timer);
          attempt.signal.addEventListener('abort', cancel, { once: true });
          return;
        }
        disconnect();
        onClosed(reason);
      }
      async function start(retry: boolean) {
        try {
          const next = await open(active, attempt.signal);
          if (!active()) {
            next.close();
            return false;
          }
          session = next;
          lastOpen = Date.now();
          next.setCloseHandler(ended);
          return active();
        } catch (error) {
          if (!active()) return false;
          if (!retry) {
            disconnect();
            throw error;
          }
          const code = error instanceof WebBackendError ? error.status : 0;
          if (code === 401) ended('session-ended');
          else if (code === 403) ended('revoked');
          else if (code === 429) ended('limited');
          else ended(code === 0 || code >= 500 ? 'interrupted' : 'ended');
          return false;
        }
      }
      return start(false);
    },
    disconnect,
  };
}
