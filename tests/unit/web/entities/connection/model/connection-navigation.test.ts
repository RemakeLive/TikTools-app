import { flushPromises } from '@vue/test-utils';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { useConnection } from '@/entities/connection/model/connection-state.ts';
import { createFakeControlClient } from '@/shared/lib/testing/fake-control-client.ts';
import { TOPIC } from '@tests/shared/index.ts';

beforeEach(() => localStorage.clear());
afterEach(() => localStorage.clear());

function setup() {
  const reply = Promise.withResolvers<unknown>();
  const { client, emitTopic } = createFakeControlClient(() => reply.promise);
  const goFeed = vi.fn();
  const connection = useConnection(client, { goFeed, translate: (key) => key });
  connection.setOpenFeedAfterConnect(true);
  return { connection, reply, goFeed, emitTopic };
}

test.each(['topic', 'reply'])('an unrelated creator cannot consume direct Connect before its %s', async (first) => {
  const { connection, reply, goFeed, emitTopic } = setup();
  connection.handleConnect('alice');
  emitTopic(TOPIC.liveConnected, { uniqueId: 'bob' });
  expect(goFeed).not.toHaveBeenCalled();
  expect(connection.uniqueId.value).toBe('alice');
  if (first === 'topic') {
    emitTopic(TOPIC.liveConnected, { uniqueId: '@Alice' });
    expect(goFeed).toHaveBeenCalledOnce();
  }
  reply.resolve({ connected: true, uniqueId: 'alice' });
  await flushPromises();
  expect(goFeed).toHaveBeenCalledOnce();
  connection.dispose();
});

test.each([true, false])('Pick LIVE waits for its own result despite passive events (connected=%s)', async (connected) => {
  const { connection, reply, goFeed, emitTopic } = setup();
  connection.handlePickLive();
  emitTopic(TOPIC.liveConnected, { uniqueId: 'bob' });
  expect(goFeed).not.toHaveBeenCalled();
  reply.resolve({ connected, uniqueId: connected ? 'alice' : null });
  await flushPromises();
  expect(goFeed).toHaveBeenCalledTimes(connected ? 1 : 0);
  if (connected) expect(connection.uniqueId.value).toBe('alice');
  emitTopic(TOPIC.liveConnected, { uniqueId: 'alice' });
  expect(goFeed).toHaveBeenCalledTimes(connected ? 1 : 0);
  connection.dispose();
});

test('Pick LIVE applies an early matching topic only when the selected creator is confirmed', async () => {
  const { connection, reply, goFeed, emitTopic } = setup();
  connection.handlePickLive();
  emitTopic(TOPIC.liveConnected, { uniqueId: '@Alice' });
  expect(goFeed).not.toHaveBeenCalled();
  reply.resolve({ connected: true, uniqueId: 'alice' });
  await flushPromises();
  expect(connection.status.value).toBe('connected');
  expect(connection.activeCreator.value).toBe('alice');
  expect(goFeed).toHaveBeenCalledOnce();
  connection.dispose();
});

test('direct Connect rejects an anonymous topic and a reply for a different creator', async () => {
  const { connection, reply, goFeed, emitTopic } = setup();
  connection.handleConnect('alice');
  emitTopic(TOPIC.liveConnected, { uniqueId: null });
  reply.resolve({ connected: true, uniqueId: 'bob' });
  await flushPromises();
  expect(goFeed).not.toHaveBeenCalled();
  connection.dispose();
});

test('Pick LIVE trusts the current reply after matching and unrelated early events', async () => {
  const { connection, reply, goFeed, emitTopic } = setup();
  connection.handlePickLive();
  emitTopic(TOPIC.liveConnected, { uniqueId: 'alice' });
  emitTopic(TOPIC.liveConnected, { uniqueId: 'bob' });
  expect(goFeed).not.toHaveBeenCalled();
  reply.resolve({ connected: true, uniqueId: '@alice' });
  await flushPromises();
  expect(connection.status.value).toBe('connected');
  expect(connection.activeCreator.value).toBe('alice');
  expect(connection.uniqueId.value).toBe('alice');
  expect(connection.recents.value).toEqual(['alice']);
  expect(goFeed).toHaveBeenCalledOnce();
  emitTopic(TOPIC.liveConnected, { uniqueId: 'alice' });
  expect(goFeed).toHaveBeenCalledOnce();
  connection.dispose();
});
