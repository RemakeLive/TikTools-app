import { PRODUCT_NAME } from '../lib/product.ts';
import { createWebSocketTransport, type LocalSessionState } from '@remakelive/host';
import { controlRequestLimit, MAX_CONTROL_REQUEST_BYTES, MAX_LIBRARY_REQUEST_BYTES } from './control-wire.ts';
export { LocalSessionError, type LocalSessionState } from '@remakelive/host';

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
    name: PRODUCT_NAME,
    requestLimit(message, bytes) {
      let limit = MAX_CONTROL_REQUEST_BYTES;
      if (bytes > MAX_CONTROL_REQUEST_BYTES && bytes <= MAX_LIBRARY_REQUEST_BYTES) {
        try {
          const method = (JSON.parse(message) as { method?: unknown }).method;
          limit = controlRequestLimit(method);
        } catch { /* intentionally ignored: malformed frames retain the ordinary ceiling */ }
      }
      return limit;
    },
  });
}
