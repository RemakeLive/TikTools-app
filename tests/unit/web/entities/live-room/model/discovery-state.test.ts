import { flushPromises } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import { ref } from 'vue';

import type { ControlClient, RpcParams } from '@/shared/api/control-client.ts';
import { ControlCallError } from '@/shared/api/control-client.ts';
import { createFakeControlClient } from '@/shared/lib/testing/fake-control-client.ts';
import type { LiveChannel } from '@/types.ts';
import { createDiscoveryState } from '@/entities/live-room/model/discovery-state.ts';
import { RPC } from '@tests/shared/index.ts';

function stubControl(respond: (method: string, params?: RpcParams) => unknown): {
  control: ControlClient;
  calls: Array<{
    method: string;
    params?: RpcParams;
  }>;
} {
  const { client: control, calls } = createFakeControlClient(respond);
  return { control, calls };
}

function page(rooms: LiveChannel[], nextOffset?: number) {
  return { rooms, nextOffset, fetchedAt: Date.now(), source: 'tiktok-live-search' };
}

function channel(uniqueId: string, roomId: string, viewers = 1): LiveChannel {
  return { uniqueId, roomId, nickname: uniqueId.toUpperCase(), title: `t-${uniqueId}`, viewers };
}

describe('createDiscoveryState', () => {
  it('requires owner IPC before including a session in any discovery page', async () => {
    const session = ref('synthetic-page-session');
    const reply = () => page([channel('test', '1')], 1);
    const browser = stubControl(reply);
    const guest = createDiscoveryState(browser.control, () => session.value);
    guest.setOpen(true);
    await flushPromises();
    expect(browser.calls[0]?.params).not.toHaveProperty('sessionCookie');

    const { control, calls } = stubControl(reply);
    const discovery = createDiscoveryState(Object.assign(control, { desktopOwner: true }), () => session.value);
    discovery.setOpen(true);
    await flushPromises();
    discovery.loadMore();
    await flushPromises();
    expect(calls[1]?.params).toMatchObject({ offset: 1, sessionCookie: session.value });
    discovery.pickRandom('');
    expect(discovery.randomCandidate.value).not.toBeNull();

    session.value = '';
    expect(discovery.rooms.value).toEqual([]);
    expect(discovery.nextOffset.value).toBeNull();
    expect(discovery.randomCandidate.value).toBeNull();
    expect(discovery.isStale()).toBe(true);
    discovery.loadMore();
    expect(calls).toHaveLength(2);
    discovery.setOpen(true);
    await flushPromises();
    expect(calls[2]?.params).not.toHaveProperty('sessionCookie');
    discovery.dispose();
    guest.dispose();
  });

  it('discards late responses and queued searches on a session change', async () => {
    const session = ref('first-search-session');
    const previous = Promise.withResolvers<unknown>();
    const current = Promise.withResolvers<unknown>();
    const signals: Array<AbortSignal | undefined> = [];
    const { client, calls } = createFakeControlClient((_method, _params, options) => {
      signals.push(options?.signal);
      return signals.length === 1 ? previous.promise : current.promise;
    });
    const discovery = createDiscoveryState(Object.assign(client, { desktopOwner: true }), () => session.value);
    discovery.setOpen(true);
    vi.useFakeTimers();
    try {
      discovery.setKeyword('pending');
      session.value = 'second-search-session';
      expect(signals[0]?.aborted).toBe(true);
      expect(discovery.status.value).toBe('idle');
      expect(discovery.keyword.value).toBe('');
      await vi.runOnlyPendingTimersAsync();
      expect(calls).toHaveLength(1);
    } finally {
      vi.useRealTimers();
    }
    discovery.setOpen(true);
    previous.resolve(page([channel('old', '1')], 1));
    await flushPromises();
    expect(discovery.rooms.value).toHaveLength(0);
    discovery.refresh();
    expect(calls).toHaveLength(2);
    expect(calls[1]?.params).toMatchObject({ sessionCookie: session.value });
    current.reject(new Error(`refused ${session.value}`));
    await flushPromises();
    expect(discovery.error.value).not.toContain(session.value);
    discovery.dispose();
  });

  it('does not cancel the next search when load more is pressed during debounce', async () => {
    const { control, calls } = stubControl(() => page([channel('first', '1')], 1));
    const discovery = createDiscoveryState(control);
    discovery.setOpen(true);
    await flushPromises();
    vi.useFakeTimers();
    try {
      discovery.setKeyword('dance');
      discovery.loadMore();
      expect(calls).toHaveLength(1);
      await vi.runOnlyPendingTimersAsync();
      expect(calls).toHaveLength(2);
      expect(calls[1]?.params).toMatchObject({ keyword: 'dance', offset: undefined });
    } finally {
      discovery.dispose();
      vi.useRealTimers();
    }
  });

  it('performs no request until the explorer is opened', async () => {
    const { control, calls } = stubControl(() => page([]));
    const discovery = createDiscoveryState(control);

    await flushPromises();
    expect(calls).toHaveLength(0);

    discovery.setOpen(true);
    await flushPromises();
    expect(calls).toHaveLength(1);
    expect(calls[0]?.method).toBe(RPC.liveChannels);
  });

  it('an unauthenticated refusal is not reported as no matches', async () => {
    const { control } = stubControl(() => {
      throw new ControlCallError('unauthenticated', 'TikTok requires a signed-in session');
    });
    const discovery = createDiscoveryState(control);

    discovery.setOpen(true);
    await flushPromises();

    expect(discovery.status.value).toBe('auth_required');
    expect(discovery.rooms.value).toHaveLength(0);
  });

  it('rate limiting is distinct from a generic failure', async () => {
    const { control } = stubControl(() => {
      throw new ControlCallError('rate_limited', 'slow down');
    });
    const discovery = createDiscoveryState(control);

    discovery.setOpen(true);
    await flushPromises();

    expect(discovery.status.value).toBe('rate_limited');
  });

  it('a generic failure keeps its message and yields no rooms', async () => {
    const { control } = stubControl(() => {
      throw new ControlCallError('timeout', 'network unreachable');
    });
    const discovery = createDiscoveryState(control);

    discovery.setOpen(true);
    await flushPromises();

    expect(discovery.status.value).toBe('error');
    expect(discovery.error.value).toBe('network unreachable');
    expect(discovery.rooms.value).toHaveLength(0);
  });

  it('rooms are deduped by roomId, preserving order', async () => {
    const { control } = stubControl(() =>
      page([channel('a', '1'), channel('b', '2'), channel('a-again', '1')]),
    );
    const discovery = createDiscoveryState(control);

    discovery.setOpen(true);
    await flushPromises();

    expect(discovery.rooms.value.map((room) => room.roomId)).toEqual(['1', '2']);
    expect(discovery.status.value).toBe('ready');
  });

  it('rapid keyword typing debounces into one request', async () => {
    const { control, calls } = stubControl(() => page([channel('a', '1')]));
    const discovery = createDiscoveryState(control);

    discovery.setOpen(true);
    await flushPromises();
    const afterOpen = calls.length;

    vi.useFakeTimers();
    try {
      discovery.setKeyword('m');
      discovery.setKeyword('mu');
      discovery.setKeyword('mus');
      await vi.advanceTimersByTimeAsync(350);
    } finally {
      vi.useRealTimers();
    }

    expect(calls.length - afterOpen).toBe(1);
    expect(calls.at(-1)?.params).toMatchObject({ keyword: 'mus' });
  });

  it('a warm page is reused instead of refetching on reopen', async () => {
    const { control, calls } = stubControl(() => page([channel('a', '1')]));
    const discovery = createDiscoveryState(control);

    discovery.setOpen(true);
    await flushPromises();
    expect(calls).toHaveLength(1);

    discovery.setOpen(false);
    discovery.setOpen(true);
    await flushPromises();
    expect(calls).toHaveLength(1);
  });

  it('an explicit refresh always goes to the network', async () => {
    const { control, calls } = stubControl(() => page([channel('a', '1')]));
    const discovery = createDiscoveryState(control);

    discovery.setOpen(true);
    await flushPromises();
    discovery.refresh();
    await flushPromises();

    expect(calls).toHaveLength(2);
  });

  it('random pick excludes the current creator', async () => {
    const { control } = stubControl(() => page([channel('current', '1'), channel('other', '2')]));
    const discovery = createDiscoveryState(control);
    discovery.setOpen(true);
    await flushPromises();

    vi.spyOn(Math, 'random').mockReturnValue(0);
    expect(discovery.pickRandom('current')?.uniqueId).toBe('other');
  });

  it('random pick indexes the whole eligible pool, not just the first room', async () => {
    const { control } = stubControl(() => page([channel('a', '1'), channel('b', '2'), channel('c', '3')]));
    const discovery = createDiscoveryState(control);
    discovery.setOpen(true);
    await flushPromises();

    vi.spyOn(Math, 'random').mockReturnValue(0.99);
    expect(discovery.pickRandom('')?.uniqueId).toBe('c');
  });

  it('random pick over an empty list reports no matches and returns null', async () => {
    const { control } = stubControl(() => page([]));
    const discovery = createDiscoveryState(control);
    discovery.setOpen(true);
    await flushPromises();

    expect(discovery.pickRandom('')).toBeNull();
    expect(discovery.notice.value).toBe('noMatches');
  });

  it('dispose cancels a pending debounced search', async () => {
    const { control, calls } = stubControl(() => page([]));
    const discovery = createDiscoveryState(control);
    discovery.setOpen(true);
    await flushPromises();
    const before = calls.length;

    vi.useFakeTimers();
    try {
      discovery.setKeyword('música');
      discovery.dispose();
      await vi.advanceTimersByTimeAsync(450);
    } finally {
      vi.useRealTimers();
    }

    expect(calls.length).toBe(before);
  });

  it('a stale listing is flagged for revalidation', async () => {
    const { control } = stubControl(() => page([channel('a', '1')]));
    const discovery = createDiscoveryState(control);
    expect(discovery.isStale()).toBe(true);

    discovery.setOpen(true);
    await flushPromises();
    expect(discovery.isStale()).toBe(false);
    discovery.markStale();
    expect(discovery.notice.value).toBe('stale');
  });
});
