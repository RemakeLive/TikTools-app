import { localFrame } from '../../tests/web-browser/live-frame.ts';

export const localChannel = 'local-test';
const intervalMs = 2_000;

/** A single synthetic room. No upstream connection, provider or real account. */
export function startLocalLive(origin: string) {
  let sequence = 0;
  return Bun.serve({
    hostname: '127.0.0.1',
    port: 0,
    maxRequestBodySize: 1024,
    async fetch(request, server) {
      const url = new URL(request.url);
      if (request.headers.get('origin') !== origin) return new Response(null, { status: 403 });
      const headers = {
        'Access-Control-Allow-Origin': origin,
        'Access-Control-Allow-Headers': 'Content-Type',
        'Access-Control-Allow-Methods': 'POST',
      };
      if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
      if (url.pathname === '/v1/live' && url.searchParams.get('uniqueId') === localChannel
        && url.searchParams.get('relayToken') === 'fixture' && server.upgrade(request, { data: {} })) return;
      if (request.method !== 'POST' || !['/v1/connect', '/v1/snapshot'].includes(url.pathname)) {
        return new Response(null, { status: 404, headers });
      }
      const input = await request.json().catch(() => null);
      if (!input || typeof input !== 'object' || !('uniqueId' in input) || input.uniqueId !== localChannel) return Response.json({ status: 'offline' }, { headers });
      const value = url.pathname === '/v1/connect'
        ? { roomId: '123', relayToken: 'fixture' }
        : { roomInfo: { viewerCount: 1, totalViewers: 1 } };
      return Response.json({ status: 'live', ...value }, { headers });
    },
    websocket: {
      data: {} as { timer?: ReturnType<typeof setInterval> },
      message(socket) {
        if (socket.data.timer) return;
        socket.data.timer = setInterval(() => {
          if (socket.send(localFrame(++sequence)) < 1) socket.close();
        }, intervalMs);
      },
      close(socket) { clearInterval(socket.data.timer); },
    },
  });
}
