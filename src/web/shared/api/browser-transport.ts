import { createWebSocketTransport, type LocalSessionState } from '@remakelive/host';
export { LocalSessionError, type LocalSessionState } from '@remakelive/host';

const REQUEST_QUEUE_BYTES = 1024 * 1024;
const SESSION_TOUCH = '/__local/session/touch';

/**
 * Validates the cookie and slides the adapter's idle window. Same-origin POST so
 * the adapter can both check Origin and reissue the cookie. A network failure
 * is `unavailable`, never `expired`: the session may still be valid.
 */
export async function touchLocalSession(): Promise<LocalSessionState> {
  try {
    const response = await fetch(SESSION_TOUCH, {
      method: 'POST', credentials: 'same-origin', cache: 'no-store', redirect: 'error',
    });
    if (response.ok) return 'ok';
    if (response.status === 401 || response.status === 403) return 'expired';
    return 'unavailable';
  } catch {
    // intentionally ignored: session recovery handles unavailability without retaining fetch errors.
    return 'unavailable';
  }
}

export function createBrowserTransport(options: Omit<Parameters<typeof createWebSocketTransport>[0], 'name' | 'requestLimit'>) {
  return createWebSocketTransport({
    ...options,
    name: 'TikTools',
    requestLimit(message, bytes) {
      let limit = REQUEST_QUEUE_BYTES;
      if (bytes > REQUEST_QUEUE_BYTES && bytes <= 8 * 1024 * 1024 + 64 * 1024) {
        try {
          const method = (JSON.parse(message) as { method?: unknown }).method;
          if (method === 'automation.library.submit' || method === 'automation.library.enqueue') limit = 8 * 1024 * 1024 + 64 * 1024;
        } catch { /* intentionally ignored: malformed frames retain the ordinary ceiling */ }
      }
      return limit;
    },
  });
}
