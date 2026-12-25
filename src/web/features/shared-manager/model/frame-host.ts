import { safeParse } from 'valibot';
import { PROTOCOL, RequestSchema, respond, type ManagerAdapter } from '@remakelive/manager/contract/v1';

const MAX_CONCURRENT_REQUESTS = 4;
const MAX_REQUESTS_PER_OPEN = 256;

export interface ManagerFrameSession {
  id: string;
  opaque: boolean;
  reply(message: unknown): void;
  close(): void;
}

/** The only route from the Manager to data in the authenticated host. */
export function createManagerFrameHost(adapter: ManagerAdapter) {
  let current = '';
  const pending = new Set<string>();
  const accepted = new Set<string>();

  return async (message: Record<string, unknown>, session: ManagerFrameSession): Promise<void> => {
    if (message['protocol'] !== PROTOCOL) return;
    if (session.opaque && message['nonce'] !== session.id) return;
    const { nonce: _nonce, ...opaqueRequest } = message;
    const request = session.opaque ? opaqueRequest : message;
    if (session.opaque && request['type'] === 'dismiss' && Object.keys(request).length === 2) {
      session.close();
      return;
    }
    const parsed = safeParse(RequestSchema, request);
    if (!parsed.success) return;
    if (current !== session.id) {
      current = session.id;
      pending.clear();
      accepted.clear();
    }
    const id = parsed.output.requestId;
    // The cross-origin v1 package generates a UUIDv4 request nonce. An ID
    // can authorize exactly one read in its authenticated frame session.
    if (accepted.has(id) || accepted.size >= MAX_REQUESTS_PER_OPEN || pending.size >= MAX_CONCURRENT_REQUESTS) return;
    accepted.add(id);
    pending.add(id);
    try {
      const response = await respond(adapter, parsed.output);
      session.reply(session.opaque ? { ...response, nonce: session.id } : response);
    } finally {
      if (current === session.id) pending.delete(id);
    }
  };
}
