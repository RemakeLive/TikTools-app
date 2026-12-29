import { isPlainRecord } from '@/shared/api/control-wire.ts';
import type { WebBackendClient } from './backend-client.ts';
import { validKickHandle } from './discovery.ts';

const consentTimeout = 5 * 60_000;
const closeCheck = 500;

export function kickChannel(payload: unknown): string | null {
  if (isPlainRecord(payload) && (payload.uniqueId === null || validKickHandle(payload.uniqueId))) return payload.uniqueId;
  throw new Error('Invalid Kick channel');
}

function requestCode(url: URL, origin: string, popup: Window, signal: AbortSignal) {
  const state = url.searchParams.get('state');
  if (url.origin !== 'https://id.kick.com' || url.pathname !== '/oauth/authorize'
    || url.username || url.password || !state || url.searchParams.getAll('state').length !== 1) {
    throw new Error('Invalid Kick consent URL');
  }
  signal.throwIfAborted();
  return new Promise<{ code: string; state: string }>((resolve, reject) => {
    const cleanup = () => {
      window.clearInterval(timer);
      window.removeEventListener('message', receive);
      signal.removeEventListener('abort', cancel);
    };
    const cancel = () => {
      cleanup();
      reject(new Error('Kick authorization cancelled'));
    };
    const receive = (event: MessageEvent) => {
      if (event.origin !== origin || event.source !== popup || !isPlainRecord(event.data)
        || event.data.type !== 'kick-oauth' || event.data.state !== state) return;
      const code = event.data.code;
      if (typeof code !== 'string' || !code || code.length > 4096) return cancel();
      cleanup();
      resolve({ code, state });
    };
    const timer = window.setInterval(() => { if (popup.closed) cancel(); }, closeCheck);
    window.addEventListener('message', receive);
    signal.addEventListener('abort', cancel, { once: true });
    try {
      popup.location.replace(url.href);
    } catch {
      cancel();
    }
  });
}

/** The backend binds the state and PKCE verifier to the signed-in Studio account. */
export async function authorizeKick(client: WebBackendClient, cancelled: AbortSignal): Promise<string> {
  const popup = window.open('about:blank', '_blank', 'popup,width=530,height=720');
  if (!popup) throw new Error('Kick popup blocked');
  const signal = AbortSignal.any([cancelled, AbortSignal.timeout(consentTimeout)]);
  try {
    const body = await client.kickAuthorization('POST', signal);
    if (!isPlainRecord(body) || typeof body.url !== 'string') throw new Error('Invalid Kick response');
    const { code, state } = await requestCode(new URL(body.url), client.origin, popup, signal);
    signal.throwIfAborted();
    const channel = kickChannel(await client.finishKick(code, state, signal));
    if (!channel) throw new Error('No authorized Kick channel');
    return channel;
  } finally {
    popup.close();
  }
}
