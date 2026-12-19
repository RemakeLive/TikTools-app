import { expect, test, vi } from 'vitest';
import { createBrowserTransport, touchLocalSession } from '../../../../../src/web/shared/api/browser-transport.ts';
import { RPC } from '../../../../shared/index.ts';

/** A scripted WebSocket: a real EventTarget that implements the whole interface, driven by the test through `open`, `receive` and `close`. */
class Socket extends EventTarget implements WebSocket {
  readonly CONNECTING = 0;
  readonly OPEN = 1;
  readonly CLOSING = 2;
  readonly CLOSED = 3;
  binaryType: BinaryType = 'blob';
  extensions = '';
  protocol = '';
  url = 'ws://127.0.0.1/__local/ws';
  readyState: WebSocket['readyState'] = 0;
  bufferedAmount = 0;
  onopen: WebSocket['onopen'] = null;
  onmessage: WebSocket['onmessage'] = null;
  onclose: WebSocket['onclose'] = null;
  onerror: WebSocket['onerror'] = null;
  sent: string[] = [];
  send(raw: string) { this.sent.push(raw); }
  close() {
    this.readyState = 3;
    this.onclose?.(new CloseEvent('close'));
  }
  open() {
    this.readyState = 1;
    this.onopen?.(new Event('open'));
  }
  receive(data: unknown) {
    this.onmessage?.(new MessageEvent('message', { data }));
  }
}
test('sends only while connected, delivers messages, and bounds buffered output', async () => {
  const socket = new Socket();
  const transport = createBrowserTransport({ url: 'ws://127.0.0.1/__local/ws', socket: () => socket });
  expect(() => transport.send('request')).toThrow('unavailable');
  const connected = transport.connect();
  socket.open();
  await connected;
  const receive = vi.fn();
  transport.attach(receive, vi.fn(), vi.fn());
  transport.send('request');
  expect(socket.sent).toEqual(['request']);
  socket.receive('response');
  expect(receive).toHaveBeenCalledWith('response');
  socket.bufferedAmount = 1024 * 1024;
  expect(() => transport.send('request')).toThrow('queue is full');
  transport.detach();
});

test('large atomic library writes are scoped by method and still respect the bounded send queue', async () => {
  for (const method of [RPC.automationLibrarySubmit, RPC.automationLibraryEnqueue]) {
    const socket = new Socket();
    const transport = createBrowserTransport({ url: 'ws://127.0.0.1/__local/ws', socket: () => socket });
    const connected = transport.connect();
    socket.open();
    await connected;
    const source = 'x'.repeat(2 * 1024 * 1024);
    transport.send(JSON.stringify({ method, params: { source } }));
    expect(socket.sent).toHaveLength(1);
    expect(() => transport.send(JSON.stringify({ method: RPC.automationUpdate, params: { source } }))).toThrow('queue is full');
    socket.bufferedAmount = 7 * 1024 * 1024;
    expect(() => transport.send(JSON.stringify({ method, params: { source } }))).toThrow('queue is full');
    transport.detach();
  }
});

test('local owner response cap accommodates full reviews while request queue stays one MiB', async () => {
  const socket = new Socket();
  const transport = createBrowserTransport({ url: 'ws://127.0.0.1/__local/ws', socket: () => socket });
  const connected = transport.connect();
  socket.open();
  await connected;
  const receive = vi.fn();
  transport.attach(receive, vi.fn(), vi.fn());
  const review = 'source'.repeat(400_000);
  socket.receive(review);
  expect(receive).toHaveBeenCalledWith(review);
  expect(socket.readyState).toBe(1);
  expect(() => transport.send('x'.repeat(1024 * 1024 + 1))).toThrow('queue is full');
  socket.receive('x'.repeat(8 * 1024 * 1024 + 1));
  expect(socket.readyState).toBe(3);
  transport.detach();
});

test('probes the session before opening and reports an expired pairing', async () => {
  const factory = vi.fn();
  const states: string[] = [];
  const transport = createBrowserTransport({
    url: 'ws://127.0.0.1/__local/ws',
    socket: factory,
    session: { probe: async () => 'expired' },
    sessionState: (state) => states.push(state),
  });
  await expect(transport.connect()).rejects.toMatchObject({ name: 'LocalSessionError', kind: 'expired' });
  expect(factory).not.toHaveBeenCalled();
  expect(states).toEqual(['expired']);
});

test('session touch distinguishes an expired cookie from an unreachable adapter', async () => {
  const fetcher = vi.fn()
    .mockResolvedValueOnce({ ok: true, status: 200 })
    .mockResolvedValueOnce({ ok: false, status: 401 })
    .mockRejectedValueOnce(new Error('offline'));
  vi.stubGlobal('fetch', fetcher);
  expect(await touchLocalSession()).toBe('ok');
  expect(await touchLocalSession()).toBe('expired');
  expect(await touchLocalSession()).toBe('unavailable');
  expect(fetcher.mock.calls[0]?.[0]).toBe('/__local/session/touch');
  expect(fetcher.mock.calls[0]?.[1]).toMatchObject({ method: 'POST', credentials: 'same-origin' });
  vi.unstubAllGlobals();
});
