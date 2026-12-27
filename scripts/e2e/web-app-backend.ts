/** Loopback RemakeBackend stand-in for the real web app E2E suite. */

const port = Number(process.env.TIKTOOLS_WEB_BACKEND_PORT ?? 4180);
const email = 'creator@example.test';
const password = 'web-test-password';
const owner = 'u-web-e2e';

interface RecordRow {
  id: string;
  revision: number;
  document: Record<string, unknown>;
}

const sessions = new Map<string, { owner: string; expiresAt: number }>();
const documents = new Map<string, RecordRow>();
const overlayTokens = new Map<string, string>();
const revoked = new Set<string>();
const listeners = new Map<string, Set<(payload: string) => void>>();

function cors(origin: string | null): HeadersInit {
  return {
    'access-control-allow-origin': origin && origin !== 'null' ? origin : '*',
    'access-control-allow-headers': 'authorization, content-type',
    'access-control-allow-methods': 'GET,POST,PUT,DELETE,OPTIONS',
    'access-control-allow-credentials': 'false',
    vary: 'Origin',
  };
}

function json(status: number, body: unknown, origin: string | null): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...cors(origin) },
  });
}

function empty(status: number, origin: string | null): Response {
  return new Response(null, { status, headers: cors(origin) });
}

function bearer(request: Request): string | undefined {
  const header = request.headers.get('authorization');
  if (!header?.startsWith('Bearer ')) return;
  return header.slice('Bearer '.length);
}

function requireSession(request: Request, origin: string | null): string | Response {
  const token = bearer(request);
  if (!token || !sessions.has(token)) return json(401, { error: 'unauthorized' }, origin);
  return token;
}

function randomToken(): string {
  return [...crypto.getRandomValues(new Uint8Array(24))].map(byte => byte.toString(16).padStart(2, '0')).join('');
}

function fanout(overlayId: string, payload: unknown): void {
  const token = overlayTokens.get(overlayId);
  if (!token) return;
  const encoded = JSON.stringify(payload);
  for (const send of listeners.get(token) ?? []) send(encoded);
}

function subscribe(token: string, send: (payload: string) => void): () => void {
  const group = listeners.get(token) ?? new Set();
  group.add(send);
  listeners.set(token, group);
  send(JSON.stringify({ type: 'ready' }));
  return () => {
    group.delete(send);
  };
}

function overlayIdFor(token: string): string | undefined {
  if (!token || revoked.has(token)) return;
  for (const [overlayId, current] of overlayTokens) {
    if (current === token) return overlayId;
  }
}

interface OverlaySocket {
  token: string;
  stop?: () => void;
}

Bun.serve<OverlaySocket>({
  hostname: '127.0.0.1',
  port,
  fetch(request, server) {
    const origin = request.headers.get('origin');
    const url = new URL(request.url);
    if (request.method === 'OPTIONS') return empty(204, origin);
    if (url.pathname === '/health') return json(200, { ok: true }, origin);

    if (url.pathname === '/v1/session' && request.method === 'POST') {
      return request.json().then((body: unknown) => {
        if (!body || typeof body !== 'object' || !('email' in body) || !('password' in body)
          || body.email !== email || body.password !== password) {
          return json(401, { error: 'unauthorized' }, origin);
        }
        const token = randomToken();
        const expiresAt = Math.floor(Date.now() / 1000) + 3600;
        sessions.set(token, { owner, expiresAt });
        return json(200, { token, owner, expires_at: expiresAt }, origin);
      });
    }
    if (url.pathname === '/v1/session' && request.method === 'DELETE') {
      const session = requireSession(request, origin);
      if (session instanceof Response) return session;
      sessions.delete(session);
      return empty(204, origin);
    }
    if (url.pathname === '/v1/documents' && request.method === 'GET') {
      const session = requireSession(request, origin);
      if (session instanceof Response) return session;
      return json(200, [...documents.values()], origin);
    }
    const documentMatch = url.pathname.match(/^\/v1\/documents\/([a-z][a-z0-9-]{0,63})$/);
    if (documentMatch && request.method === 'GET') {
      const session = requireSession(request, origin);
      if (session instanceof Response) return session;
      const record = documents.get(documentMatch[1] ?? '');
      return record ? json(200, record, origin) : json(404, { error: 'not_found' }, origin);
    }
    if (documentMatch && request.method === 'PUT') {
      const session = requireSession(request, origin);
      if (session instanceof Response) return session;
      return request.json().then((body: unknown) => {
        if (!body || typeof body !== 'object' || !('expected_revision' in body) || !('document' in body)
          || typeof body.expected_revision !== 'number' || !body.document || typeof body.document !== 'object') {
          return json(400, { error: 'invalid' }, origin);
        }
        const id = documentMatch[1] ?? '';
        const current = documents.get(id);
        if ((current?.revision ?? 0) !== body.expected_revision) return json(409, { error: 'conflict' }, origin);
        const record = {
          id,
          revision: (current?.revision ?? 0) + 1,
          document: body.document as Record<string, unknown>,
        };
        documents.set(id, record);
        return json(200, record, origin);
      });
    }
    if (url.pathname === '/v1/web-plugins' && request.method === 'GET') {
      return json(200, [
        { id: 'tiktools.stage-alerts', targets: ['web'] },
        { id: 'overlay.declarative', targets: ['web'] },
        { id: 'hotkeys', targets: ['desktop'] },
        { id: 'minecraft', targets: ['desktop'] },
        { id: 'peak', targets: ['desktop'] },
        { id: 'repo.game', targets: ['desktop'] },
        { id: 'sonora', targets: ['desktop'] },
        { id: 'local-actions', targets: ['desktop'] },
      ], origin);
    }
    const overlayMatch = url.pathname.match(/^\/v1\/overlays\/([a-z][a-z0-9-]{0,63})\/(token|token\/rotate|token\/revoke|signals)$/);
    if (overlayMatch) {
      const session = requireSession(request, origin);
      if (session instanceof Response) return session;
      const overlayId = overlayMatch[1] ?? '';
      const action = overlayMatch[2];
      if (action === 'token' && request.method === 'POST') {
        const token = overlayTokens.get(overlayId) ?? randomToken();
        overlayTokens.set(overlayId, token);
        revoked.delete(token);
        return json(200, { overlayId, token }, origin);
      }
      if (action === 'token/rotate' && request.method === 'POST') {
        const previous = overlayTokens.get(overlayId);
        if (previous) revoked.add(previous);
        const token = randomToken();
        overlayTokens.set(overlayId, token);
        return json(200, { overlayId, token }, origin);
      }
      if (action === 'token/revoke' && request.method === 'POST') {
        const previous = overlayTokens.get(overlayId);
        if (previous) revoked.add(previous);
        overlayTokens.delete(overlayId);
        return empty(204, origin);
      }
      if (action === 'signals' && request.method === 'POST') {
        return request.json().then((body: unknown) => {
          fanout(overlayId, body);
          return empty(204, origin);
        });
      }
    }
    if (url.pathname === '/v1/overlay-player' && request.method === 'GET') {
      const overlayId = overlayIdFor(url.searchParams.get('token') ?? '');
      return overlayId ? json(200, { overlayId }, origin) : json(401, { error: 'unauthorized' }, origin);
    }
    if (url.pathname === '/v1/overlay-player/events' && request.method === 'GET') {
      const token = url.searchParams.get('token') ?? '';
      if (!overlayIdFor(token)) return json(401, { error: 'unauthorized' }, origin);
      const stream = new ReadableStream({
        start(controller) {
          const encoder = new TextEncoder();
          const send = (payload: string) => controller.enqueue(encoder.encode(`data: ${payload}\n\n`));
          const stop = subscribe(token, send);
          const heartbeat = setInterval(() => controller.enqueue(encoder.encode(': ping\n\n')), 15000);
          request.signal.addEventListener('abort', () => {
            clearInterval(heartbeat);
            stop();
            controller.close();
          });
        },
      });
      return new Response(stream, {
        headers: {
          'content-type': 'text/event-stream',
          'cache-control': 'no-store',
          ...cors(origin),
        },
      });
    }
    if (url.pathname === '/v1/overlay-player/live' && request.method === 'GET') {
      const token = url.searchParams.get('token') ?? '';
      if (!overlayIdFor(token) || !server.upgrade(request, { data: { token } })) {
        return json(401, { error: 'unauthorized' }, origin);
      }
      return undefined;
    }
    if (url.pathname === '/v1/connect' && request.method === 'POST') {
      return json(200, { status: 'offline' }, origin);
    }
    return json(404, { error: 'not_found' }, origin);
  },
  websocket: {
    open(socket) {
      const token = socket.data.token;
      socket.data.stop = subscribe(token, payload => socket.send(payload));
    },
    close(socket) {
      socket.data.stop?.();
    },
    message() { /* Overlay players are read-only. */ },
  },
});

console.log(`web-app backend mock listening on http://127.0.0.1:${port}`);
