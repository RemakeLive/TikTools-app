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

const RETRY_START_MS = 500;
const RETRY_MAX_MS = 8_000;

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

function readAlert(data: unknown, onAlert: (alert: OverlayAlertMessage) => void): void {
  try {
    const payload: unknown = JSON.parse(String(data));
    const alert = parseAlert(payload);
    if (alert) onAlert(alert);
  } catch { /* Ignore malformed relay frames. */ }
}

function waitForSocket(socket: WebSocket): Promise<boolean> {
  return new Promise((resolve) => {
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
  const closeSource = () => {
    source.close();
  };
  source.onmessage = (event) => readAlert(event.data, onAlert);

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
  if (opened) {
    return {
      close() {
        if (closed) return;
        closed = true;
        closeSource();
      },
    };
  }

  closeSource();
  return connectOverlaySocket(token, origin, onAlert);
}

async function connectOverlaySocket(
  token: string,
  origin: string,
  onAlert: (alert: OverlayAlertMessage) => void,
): Promise<OverlayPlayerHandle | null> {
  let closed = false;
  let socket: WebSocket | undefined;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  let delay = RETRY_START_MS;

  const clearRetry = () => {
    if (retryTimer === undefined) return;
    clearTimeout(retryTimer);
    retryTimer = undefined;
  };

  const scheduleRetry = () => {
    if (closed || retryTimer !== undefined) return;
    retryTimer = setTimeout(() => {
      retryTimer = undefined;
      void openSocket();
    }, delay);
    delay = Math.min(delay * 2, RETRY_MAX_MS);
  };

  async function openSocket(): Promise<boolean> {
    if (closed) return false;
    if (!await loadDocument(origin, token)) {
      scheduleRetry();
      return false;
    }
    const next = new WebSocket(`${socketOrigin(origin)}/v1/overlay-player/live?token=${encodeURIComponent(token)}`);
    socket = next;
    const ready = await waitForSocket(next);
    if (closed || socket !== next) {
      next.close();
      return false;
    }
    if (!ready) {
      next.close();
      scheduleRetry();
      return false;
    }
    delay = RETRY_START_MS;
    next.addEventListener('message', (event) => readAlert(event.data, onAlert));
    next.addEventListener('close', () => {
      if (closed || socket !== next) return;
      socket = undefined;
      scheduleRetry();
    });
    return true;
  }

  if (!await openSocket()) {
    if (!closed && retryTimer === undefined) return null;
  }
  return {
    close() {
      if (closed) return;
      closed = true;
      clearRetry();
      socket?.close();
      socket = undefined;
    },
  };
}
