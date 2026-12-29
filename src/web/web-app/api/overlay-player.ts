import { isPlainRecord } from '@/shared/api/control-wire.ts';
import { overlayRelayOrigin } from '../origins.ts';

export interface OverlayAlertMessage {
  readonly type: 'test' | 'signal' | 'stop' | 'ready';
  readonly text?: string;
  readonly name?: string;
}

export interface OverlayPlayerHandle {
  close(): void;
}

const initialRetryMs = 500;
const maxRetryMs = 15_000;

function waitToRetry(delay: number, signal: AbortSignal): Promise<void> {
  return new Promise(resolve => {
    const timer = setTimeout(done, delay);
    function done() {
      clearTimeout(timer);
      signal.removeEventListener('abort', done);
      resolve();
    }
    signal.addEventListener('abort', done, { once: true });
  });
}

async function readOverlay(path: string, signal: AbortSignal, retry = true): Promise<unknown> {
  let delay = initialRetryMs;
  while (!signal.aborted) {
    const attempt = new AbortController();
    const abort = () => attempt.abort();
    const timer = setTimeout(abort, maxRetryMs);
    signal.addEventListener('abort', abort, { once: true });
    try {
      const response = await fetch(path, {
        redirect: 'error', credentials: 'omit', cache: 'no-store', signal: attempt.signal,
      });
      if (response.ok) return await response.json();
      if (response.status < 500 && response.status !== 408 && response.status !== 429) return null;
    } catch {
      // A browser source may start before the relay is online.
    } finally {
      clearTimeout(timer);
      signal.removeEventListener('abort', abort);
    }
    if (!retry || signal.aborted) break;
    await waitToRetry(delay, signal);
    delay = Math.min(maxRetryMs, delay * 2);
  }
  return null;
}

/** The server names SSE frames and retains a cursor per EventSource.
 * Leave transient reconnects to the browser so Last-Event-ID survives. */
export async function connectOverlayPlayer(
  token: string,
  relay: string,
  onAlert: (alert: OverlayAlertMessage) => void,
  signal = new AbortController().signal,
  onDocument?: (document: Record<string, unknown>) => void,
): Promise<OverlayPlayerHandle | null> {
  if (!/^[0-9a-f]{64}$/.test(token)) return null;
  const path = `${overlayRelayOrigin(relay)}/v1/overlay-access/${token}`;
  const record = await readOverlay(path, signal);
  if (signal.aborted) return null;
  if (!isPlainRecord(record) || typeof record.id !== 'string' || !isPlainRecord(record.document)
    || record.document.schema !== 'overlay/v1') return null;

  // A browser source may outlive several edits. Refresh just before display
  // and cancel stale reads on replacement, disconnect or page teardown.
  let pending: AbortController | undefined;
  async function display(alert: OverlayAlertMessage) {
    if (onDocument) {
      pending?.abort();
      const read = new AbortController();
      pending = read;
      const latest = await readOverlay(path, read.signal, false);
      if (read.signal.aborted || signal.aborted) return;
      pending = undefined;
      if (!isPlainRecord(latest) || latest.id !== recordId || !isPlainRecord(latest.document)
        || latest.document.schema !== 'overlay/v1') return;
      onDocument(latest.document);
    }
    onAlert(alert);
  }
  const recordId = record.id;
  const source = new EventSource(path + '/events?live=1');
  let closed = false;
  let reconnecting = false;
  source.onopen = () => {
    if (!closed && reconnecting) onAlert({ type: 'ready' });
    reconnecting = false;
  };
  source.addEventListener('hello', () => {
    if (!closed) onAlert({ type: 'ready' });
  });
  source.addEventListener('alert', (event) => {
    if (closed) return;
    let data: unknown;
    try {
      data = JSON.parse(event.data);
    } catch {
      return;
    }
    if (!isPlainRecord(data) || data.overlay_id !== record.id || typeof data.text !== 'string'
      || (data.kind !== 'alert' && data.kind !== 'test')) return;
    if (data.signal !== undefined && typeof data.signal !== 'string') return;
    void display({ type: data.kind === 'alert' ? 'signal' : 'test', text: data.text, name: data.signal });
  });
  source.onerror = () => {
    pending?.abort();
    reconnecting = true;
    if (!closed) onAlert({ type: 'stop' });
  };
  // Older embedded browsers support AbortController but lack AbortSignal.any.
  function close() {
    if (closed) return;
    closed = true;
    signal.removeEventListener('abort', close);
    pending?.abort();
    source.close();
  }
  signal.addEventListener('abort', close, { once: true });
  return { close };
}
