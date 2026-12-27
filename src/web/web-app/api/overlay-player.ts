import { isPlainRecord } from '@/shared/api/control-wire.ts';
import { overlayRelayOrigin, socketOrigin } from '../origins.ts';

export interface OverlayAlertMessage {
  readonly type: 'test' | 'signal' | 'stop' | 'ready';
  readonly text?: string;
  readonly name?: string;
}

export interface OverlayPlayerHandle {
  close(): void;
}

function parseAlert(value: unknown): OverlayAlertMessage | null {
  if (!isPlainRecord(value) || typeof value.type !== 'string') return null;
  if (value.type !== 'test' && value.type !== 'signal' && value.type !== 'stop' && value.type !== 'ready') return null;
  return {
    type: value.type,
    ...(typeof value.text === 'string' ? { text: value.text } : {}),
    ...(typeof value.name === 'string' ? { name: value.name } : {}),
  };
}

async function loadDocument(relay: string, token: string): Promise<boolean> {
  const url = new URL('/v1/overlay-player', relay);
  url.searchParams.set('token', token);
  const response = await fetch(url, { method: 'GET', redirect: 'error', credentials: 'omit' });
  if (!response.ok) return false;
  const payload: unknown = await response.json().catch(() => null);
  return isPlainRecord(payload) && typeof payload.overlayId === 'string';
}

/** Read-only overlay subscription. The session bearer never enters this module. */
export async function connectOverlayPlayer(
  token: string,
  relay: string,
  onAlert: (alert: OverlayAlertMessage) => void,
): Promise<OverlayPlayerHandle | null> {
  if (!token) return null;
  const origin = overlayRelayOrigin(relay);
  if (!await loadDocument(origin, token)) return null;

  const source = new EventSource(`${origin}/v1/overlay-player/events?token=${encodeURIComponent(token)}`);
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    source.close();
  };
  source.onmessage = (event) => {
    try {
      const payload: unknown = JSON.parse(String(event.data));
      const alert = parseAlert(payload);
      if (alert) onAlert(alert);
    } catch { /* Ignore malformed relay frames. */ }
  };

  const opened = await new Promise<boolean>((resolve) => {
    const timer = setTimeout(() => resolve(source.readyState === EventSource.OPEN), 4000);
    source.onopen = () => {
      clearTimeout(timer);
      resolve(true);
    };
    source.onerror = () => {
      if (source.readyState === EventSource.CLOSED) {
        clearTimeout(timer);
        resolve(false);
      }
    };
  });
  if (opened) return { close };

  close();
  const socket = new WebSocket(`${socketOrigin(origin)}/v1/overlay-player/live?token=${encodeURIComponent(token)}`);
  const socketOpened = await new Promise<boolean>((resolve) => {
    const timer = setTimeout(() => resolve(false), 4000);
    socket.addEventListener('open', () => {
      clearTimeout(timer);
      resolve(true);
    });
    socket.addEventListener('error', () => {
      clearTimeout(timer);
      resolve(false);
    });
  });
  if (!socketOpened) {
    socket.close();
    return null;
  }
  socket.addEventListener('message', (event) => {
    try {
      const payload: unknown = JSON.parse(String(event.data));
      const alert = parseAlert(payload);
      if (alert) onAlert(alert);
    } catch { /* Ignore malformed relay frames. */ }
  });
  return {
    close() {
      socket.close();
    },
  };
}
