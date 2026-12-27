export const localChannel = 'local-test';
const intervalMs = 2_000;

/** A single synthetic room. No upstream connection, provider or real account. */
export function startLocalLive(origins: readonly string[], creator: string, frame?: (id: number) => Uint8Array) {
  let sequence = 0;
  return Bun.serve({
    hostname: '127.0.0.1',
    port: 0,
    maxRequestBodySize: 1024,
    async fetch(request, server) {
      const url = new URL(request.url);
      const origin = request.headers.get('origin');
      if (!origin || !origins.includes(origin) || request.headers.get('host') !== '127.0.0.1:' + server.port) {
        return new Response(null, { status: 403 });
      }
      const headers = {
        'Access-Control-Allow-Origin': origin,
        'Access-Control-Allow-Headers': 'Content-Type',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      };
      if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
      if (url.pathname === '/v1/live' && url.searchParams.get('uniqueId') === creator
        && url.searchParams.get('relayToken') === 'fixture' && server.upgrade(request, { data: {} })) return;
      if (request.method === 'GET' && url.pathname === '/v1/discovery/channels') {
        const rooms = [{ uniqueId: creator, roomId: '42', nickname: 'Sample Creator', viewers: 17 }];
        return Response.json({ rooms, nextCursor: null }, { headers });
      }
      if (request.method !== 'POST' || !['/v1/connect', '/v1/snapshot'].includes(url.pathname)) {
        return new Response(null, { status: 404, headers });
      }
      const input = await request.json().catch(() => null);
      if (!input || typeof input !== 'object' || !('uniqueId' in input) || input.uniqueId !== creator) return Response.json({ status: 'offline' }, { headers });
      const value = url.pathname === '/v1/connect'
        ? { roomId: '42', relayToken: 'fixture' }
        : { roomInfo: { viewerCount: 17, totalViewers: 31 } };
      return Response.json({ status: 'live', ...value }, { headers });
    },
    websocket: {
      data: {} as { timer?: ReturnType<typeof setInterval> },
      message(socket, data) {
        if (typeof data === 'string' || !data.length) return socket.close(1003);
        if (!frame || socket.data.timer) return;
        socket.data.timer = setInterval(() => {
          if (socket.send(frame(++sequence)) < 1) socket.close();
        }, intervalMs);
      },
      close(socket) { clearInterval(socket.data.timer); },
    },
  });
}
