import { createPinia } from 'pinia';
import { createApp } from 'vue';
import { afterEach, expect, test, vi } from 'vitest';
import { demoManagerProfile } from '@/demo/fixtures/manager-profile.ts';
import { useManagerAdapter } from '@/features/shared-manager/model/manager-entries.ts';
import { createControlClient } from '@/shared/api/control-client.ts';
import { controlClientKey } from '@/shared/api/use-control-client.ts';
import { MESSAGE_TYPE, RPC, defined } from '@tests/shared/index.ts';

const profilePageSize = 50;
const readLatencyMs = 600;
const managerDeadlineMs = 7_000;

interface ProfileRequest {
  id: string;
  method: string;
  params: { id?: string };
}

function fixture({ stallList = false } = {}) {
  const items = Array.from({ length: profilePageSize }, (_, index) => ({
    ...demoManagerProfile.meta,
    id: `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
  }));
  let receive: ((message: string) => void) | undefined;
  const reads: string[] = [];
  let active = 0;
  let peak = 0;
  const client = createControlClient({ transport: {
    attach(listener) {
      receive = listener;
    },
    detach() {
      receive = undefined;
    },
    send(raw) {
      const request: ProfileRequest = JSON.parse(raw);
      const reply = (result: unknown) => {
        receive?.(JSON.stringify({ type: MESSAGE_TYPE.rpcResponse, response: { id: request.id, result } }));
      };
      if (request.method === RPC.cloudLibraryList) {
        if (!stallList) reply({ items, nextCursor: null });
        return;
      }
      expect(request.method).toBe(RPC.cloudLibraryRead);
      const id = defined(request.params.id, 'profile ID');
      reads.push(id);
      active++;
      peak = Math.max(peak, active);
      if (id === items[0]?.id) return;
      const item = defined(items.find(candidate => candidate.id === id), 'profile metadata');
      const meta = id === items[1]?.id ? { ...item, revision: '2' } : item;
      setTimeout(() => {
        active--;
        reply({ ...demoManagerProfile, meta });
      }, readLatencyMs);
    },
  } });
  client.attach();
  const app = createApp({});
  app.use(createPinia());
  app.provide(controlClientKey, client);
  const session = new AbortController();
  const adapter = app.runWithContext(() => useManagerAdapter(
    () => {
      throw new Error('profile requests do not read local automation state');
    },
    () => session.signal,
  ));
  return { adapter, client, items, peak: () => peak, reads, session };
}

afterEach(() => vi.useRealTimers());

test('a slow profile page returns validated results before the frame deadline', async () => {
  vi.useFakeTimers();
  const { adapter, client, items, peak, reads } = fixture();
  const pending = adapter.list('profiles');
  const completed = vi.fn();
  void pending.then(completed);

  await vi.advanceTimersByTimeAsync(managerDeadlineMs - 1);
  expect(completed).toHaveBeenCalledOnce();
  const result = await pending;
  expect(result.domain).toBe('profiles');
  expect(result.entries.length).toBeGreaterThan(4);
  expect(result.entries.map(row => row.id)).toEqual(items.slice(2, result.entries.length + 2).map(item => item.id));
  expect(peak()).toBe(4);
  expect(reads.length).toBeLessThan(profilePageSize);
  expect(client.diagnostics?.().pending).toBe(0);
  client.detach();
});

test('closing the Manager cancels an outstanding public profile page', async () => {
  vi.useFakeTimers();
  const { adapter, client, reads, session } = fixture({ stallList: true });
  const pending = adapter.list('profiles');
  expect(client.diagnostics?.().pending).toBe(1);
  session.abort();

  await expect(pending).rejects.toMatchObject({ code: 'cancelled' });
  expect(reads).toHaveLength(0);
  expect(client.diagnostics?.().pending).toBe(0);
  client.detach();
});
