import { expect, test } from 'bun:test';
import { localChannel, startLocalLive } from '@repo/scripts/dev/local-live.ts';
import { parseLiveBatch } from '@demo/runtime/live-events.ts';
import { decodePushFrame } from '@demo/runtime/live-protobuf.ts';
import { localFrame } from '@tests/web-browser/live-frame.ts';

test('local simulation only admits the controller origin and its synthetic channel', async () => {
  const origin = 'http://127.0.0.1:4175';
  const server = startLocalLive([origin], localChannel, localFrame);
  const connect = (uniqueId: string, from = origin) => fetch(new URL('v1/connect', server.url), {
    method: 'POST', headers: { origin: from }, body: JSON.stringify({ uniqueId }),
  });
  try {
    expect((await connect(localChannel, 'null')).status).toBe(403);
    expect(await (await connect('unavailable')).json()).toEqual({ status: 'offline' });
    const response = await connect(localChannel);
    expect(response.headers.get('access-control-allow-origin')).toBe(origin);
    expect(await response.json()).toMatchObject({ status: 'live', roomId: '42' });
  } finally {
    await server.stop(true);
  }
});

test('local frames pass the real decoder with distinct observation IDs', () => {
  const events = [1, 2, 3].flatMap(id => parseLiveBatch(decodePushFrame(localFrame(id)).payload).events);
  expect(events[0]).toMatchObject({ type: 'gift', giftName: 'Rose', msgId: '1' });
  expect(events[1]).toMatchObject({ type: 'social', action: 1, msgId: '2' });
  expect(events[2]).toMatchObject({ type: 'chat', comment: 'Hello 3', msgId: '3' });
});
