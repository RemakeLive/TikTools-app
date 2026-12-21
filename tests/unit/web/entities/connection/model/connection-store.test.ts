import { RPC, TOPIC } from '@tests/shared/index.ts';
import { flushPromises } from '@vue/test-utils';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { getSavedUsername } from '@/entities/connection/lib/creator-preferences.ts';
import { useConnectionStore } from '@/entities/connection/model/connection-store.ts';
import { createFakeControlClient, createStoreHarness } from '@/shared/lib/testing/fake-control-client.ts';

beforeEach(() => localStorage.clear());
afterEach(() => localStorage.clear());

function setup() {
  const pending: Array<(record: unknown) => void> = [];
  const control = createFakeControlClient((method) => method === RPC.creatorsGet
    ? new Promise((resolve) => { pending.push(resolve); })
    : { creators: [] });
  const connection = createStoreHarness(control.client).use(() => useConnectionStore());
  return { ...control, connection, pending };
}

test('disposing the connection store releases creator updates and ignores replies in flight', async () => {
  const { connection, pending, emitTopic, calls, listenerCount } = setup();
  const request = connection.refreshCreators();
  connection.dispose();
  emitTopic(TOPIC.creatorChanged, {});
  void connection.refreshCreators();
  pending[0]?.({ creator: { uniqueId: 'retired' } });
  await request;
  expect(getSavedUsername()).toBe('');
  expect(connection.recents).toEqual([]);
  expect(connection.activeCreatorRecord).toBeNull();
  expect(listenerCount()).toBe(0);
  expect(calls.map(({ method }) => method)).toEqual([RPC.creatorsGet, RPC.creatorsRecent]);
});

test('a slower startup refresh cannot replace a newer creator notification', async () => {
  const { connection, pending, emitTopic } = setup();
  const startup = connection.refreshCreators();
  emitTopic(TOPIC.creatorChanged, {});
  pending[1]?.({ creator: { uniqueId: 'current' } });
  await flushPromises();
  pending[0]?.({ creator: { uniqueId: 'previous' } });
  await startup;
  expect(connection.activeCreatorRecord?.uniqueId).toBe('current');
  expect(getSavedUsername()).toBe('current');
  expect(connection.recents).toEqual(['current']);
  connection.dispose();
});
