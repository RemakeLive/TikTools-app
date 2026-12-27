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

/** The server names SSE frames and retains a cursor per EventSource.
 * Leave transient reconnects to the browser so Last-Event-ID survives. */
export async function connectOverlayPlayer(
  token: string,
  relay: string,
  onAlert: (alert: OverlayAlertMessage) => void,
): Promise<OverlayPlayerHandle | null> {
  if (!/^[0-9a-f]{64}$/.test(token)) return null;
  const path = `${overlayRelayOrigin(relay)}/v1/overlay-access/${token}`;
  const response = await fetch(path, { redirect: 'error', credentials: 'omit' });
  if (!response.ok) return null;
  const record: unknown = await response.json().catch(() => null);
  if (!isPlainRecord(record) || typeof record.id !== 'string' || !isPlainRecord(record.document)
    || record.document.schema !== 'overlay/v1') return null;

  const source = new EventSource(path + '/events');
  let closed = false;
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
    onAlert({ type: data.kind === 'alert' ? 'signal' : 'test', text: data.text });
  });
  source.onerror = () => {
    if (!closed) onAlert({ type: 'stop' });
  };
  return {
    close() {
      closed = true;
      source.close();
    },
  };
}
