import { describe, expect, it } from 'vitest';
import { createApp } from 'vue';
import { createFakeControlClient, storePlugins } from '@/shared/lib/testing/fake-control-client.ts';
import { useGlobalsStore } from '@/entities/runtime-global/model/globals-store.ts';
import { useCapabilityStore } from '@/entities/runtime/model/capabilities-store.ts';
import { RPC } from '@tests/shared/index.ts';

function setup(handler: Parameters<typeof createFakeControlClient>[0]) {
  const { client, calls } = createFakeControlClient(handler);
  const app = createApp({});
  for (const plugin of storePlugins(client)) app.use(plugin);
  const store = app.runWithContext(() => useGlobalsStore());
  const capabilities = app.runWithContext(() => useCapabilityStore());
  return { store, calls, capabilities };
}

describe('useGlobalsStore', () => {
  it('clears typed variables and ignores a save that finishes after the account closes', async () => {
    const pending = Promise.withResolvers<unknown>();
    const revision = 'a'.repeat(64);
    const variables = { welcome: { type: 'text', value: 'Hello' } } as const;
    const { store, capabilities, calls } = setup(method => {
      if (method === RPC.rpcDiscover) return { methods: [{ name: RPC.globalsTypedList }, { name: RPC.globalsTypedReplace }] };
      if (method === RPC.globalsTypedList) return { revision, variables };
      return pending.promise;
    });
    await store.loadAfterDiscovery(capabilities.refresh('account'), () => false);
    expect(store.globals).toEqual({ welcome: 'Hello' });
    const saving = store.saveTyped(revision, variables);
    capabilities.invalidate();
    store.clear();
    pending.resolve({ revision, variables });
    await saving;
    expect(store.globals).toEqual({});
    expect(store.revision).toBeNull();
    expect(calls.map(entry => entry.method)).toEqual([RPC.rpcDiscover, RPC.globalsTypedList, RPC.globalsTypedReplace]);
  });

  it('drops a late discovery rejection and falls back only for the current host', async () => {
    const { store, calls } = setup(() => ({ globals: { score: '7' } }));
    let rejectFirst!: (reason: Error) => void;
    const first = new Promise<boolean>((_, reject) => { rejectFirst = reject; });
    const pending = store.loadAfterDiscovery(first, () => false);
    await store.loadAfterDiscovery(Promise.resolve(true), () => false);
    rejectFirst(new Error('old host'));
    await pending;
    expect(calls.map(call => call.method)).toEqual([RPC.globalsList]);
    await store.loadAfterDiscovery(Promise.reject(new Error('legacy host')), () => false);
    expect(calls.map(call => call.method)).toEqual([RPC.globalsList, RPC.globalsList]);
    await store.loadAfterDiscovery(Promise.resolve(false), () => false);
    await store.loadAfterDiscovery(Promise.resolve(true), () => true);
    expect(calls).toHaveLength(2);
    expect(store.loading).toBe(false);
  });

  it('loads string globals and drops other values', async () => {
    const { store } = setup(() => ({ globals: { commandPort: '46665', dropped: 42 } }));
    await store.load();
    expect(store.globals).toEqual({ commandPort: '46665' });
    expect(store.error).toBeNull();
    expect(store.loading).toBe(false);
  });

  it('surfaces host errors on load', async () => {
    const { store } = setup(() => {
      throw new Error('host down');
    });
    await store.load();
    expect(store.error).toBe('host down');
  });

  it('saves only the diff: deletions first, then sorted writes', async () => {
    const { store, calls } = setup((method) =>
      method === RPC.globalsList ? { globals: { keep: '1', stale: 'x', change: 'old' } } : { ok: true },
    );
    await store.load();
    await store.save({ keep: '1', change: 'new', added: 'a' });
    expect(calls.map((call) => [call.method, call.params])).toEqual([
      [RPC.globalsList, {}],
      ['globals.delete', { key: 'stale' }],
      [RPC.globalsSet, { key: 'added', value: 'a' }],
      [RPC.globalsSet, { key: 'change', value: 'new' }],
    ]);
    expect(store.globals).toEqual({ keep: '1', change: 'new', added: 'a' });
  });

  it('resyncs from the host and keeps the error when a write fails', async () => {
    const { store } = setup((method) => {
      if (method === RPC.globalsList) return { globals: { keep: '1' } };
      throw new Error('write failed');
    });
    await store.load();
    await expect(store.save({ keep: '2' })).rejects.toThrow('write failed');
    expect(store.error).toBe('write failed');
    expect(store.globals).toEqual({ keep: '1' });
  });
});
