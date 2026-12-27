import { afterEach, describe, expect, test, vi } from 'vitest';
import { connectOverlayPlayer } from '@/web-app/api/overlay-player.ts';

class FakeSocket {
  static instances: FakeSocket[] = [];
  readyState = 0;
  listeners = new Map<string, Array<(event: { data?: string }) => void>>();
  constructor(readonly url: string) {
    FakeSocket.instances.push(this);
    queueMicrotask(() => this.open());
  }
  addEventListener(type: string, listener: (event: { data?: string }) => void) {
    const group = this.listeners.get(type) ?? [];
    group.push(listener);
    this.listeners.set(type, group);
  }
  open() {
    this.readyState = 1;
    for (const listener of this.listeners.get('open') ?? []) listener({});
  }
  close() {
    this.readyState = 3;
    for (const listener of this.listeners.get('close') ?? []) listener({});
  }
}

const retryWaitMs = 600;

describe('overlay player reconnect', () => {
  afterEach(() => {
    FakeSocket.instances = [];
    vi.unstubAllGlobals();
  });

  test('retries the WebSocket after an unexpected close and stops after dispose', async () => {
    vi.stubGlobal('EventSource', class {
      static CLOSED = 2;
      readyState = 2;
      onopen: (() => void) | null = null;
      onerror: (() => void) | null = null;
      onmessage: ((event: { data: string }) => void) | null = null;
      constructor() {
        queueMicrotask(() => this.onerror?.());
      }
      close() { this.readyState = 2; }
    });
    vi.stubGlobal('WebSocket', FakeSocket);
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ overlayId: 'stage-alerts' }), { status: 200 }));

    const handle = await connectOverlayPlayer('read-token', 'http://127.0.0.1:4180', () => undefined);
    expect(handle).not.toBeNull();
    expect(FakeSocket.instances).toHaveLength(1);
    FakeSocket.instances[0]?.close();
    await new Promise(resolve => setTimeout(resolve, retryWaitMs));
    expect(FakeSocket.instances.length).toBeGreaterThan(1);
    handle?.close();
    const count = FakeSocket.instances.length;
    FakeSocket.instances.at(-1)?.close();
    await new Promise(resolve => setTimeout(resolve, retryWaitMs));
    expect(FakeSocket.instances).toHaveLength(count);
  }, 10_000);
});
