// Standalone fictional relay. Only accept the two development demo origins.
const origins = new Set(['http://localhost:4174', 'http://127.0.0.1:4174']);
const creator = 'sample_creator';
const roomId = '42';
const relayToken = 'fixture-only';
const server = Bun.serve({
  hostname: '127.0.0.1',
  port: 0,
  fetch(request, server) {
    const origin = request.headers.get('origin');
    if (!origin || !origins.has(origin) || request.headers.get('host') !== '127.0.0.1:' + server.port) {
      return new Response(null, { status: 403 });
    }
    const headers = {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    };
    if (request.method === 'OPTIONS') return new Response(null, { headers, status: 204 });
    const { pathname, searchParams } = new URL(request.url);
    if (pathname === '/v1/live' && searchParams.get('relayToken') === relayToken
        && searchParams.get('uniqueId') === creator && server.upgrade(request)) return;
    if (pathname === '/v1/connect' && request.method === 'POST') {
      return Response.json({ status: 'live', roomId, relayToken }, { headers });
    }
    if (pathname === '/v1/snapshot' && request.method === 'POST') {
      return Response.json({ status: 'live', roomInfo: { viewerCount: 17, totalViewers: 31 } }, { headers });
    }
    if (pathname === '/v1/discovery/channels' && request.method === 'GET') {
      const rooms = [{ uniqueId: creator, roomId, nickname: 'Sample Creator', viewers: 17 }];
      return Response.json({ rooms, nextCursor: null }, { headers });
    }
    return new Response(null, { status: 404, headers });
  },
  websocket: {
    message(socket, data) {
      if (typeof data === 'string' || !data.length) socket.close(1003);
    },
  },
});
console.log(server.url.origin);
