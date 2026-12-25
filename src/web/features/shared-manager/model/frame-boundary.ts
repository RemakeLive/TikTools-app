import { isPlainRecord } from '@/shared/api/control-wire.ts';

export function trustedFrameMessage(event: MessageEvent, frame: HTMLIFrameElement | null, origin: string) {
  if (!frame?.contentWindow || event.source !== frame.contentWindow || event.origin !== origin) return null;
  return isPlainRecord(event.data) ? event.data : null;
}

/** Available in the desktop custom scheme as well as secure HTTP contexts. */
export function newManagerNonce(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(24)), byte => byte.toString(16).padStart(2, '0')).join('');
}
