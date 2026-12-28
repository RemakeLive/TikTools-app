import { afterEach, expect, test, vi } from 'vitest';
import { browserRecords } from '@/web-app/api/browser-records.ts';
import { readRules } from '@/web-app/hosted-rules.ts';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test('web automations keep working when the browser denies access to storage', async () => {
  const open = vi.fn(() => { throw new DOMException('Denied', 'SecurityError'); });
  vi.stubGlobal('indexedDB', { open });
  const records = browserRecords();
  await records.replace(1, readRules());
  await records.replace(2, readRules());
  expect(open).toHaveBeenCalledTimes(1);
  expect(await records.read(2)).toBeUndefined();
  records.close();
});

test('secrets and unconfirmed reads never open an IndexedDB store', async () => {
  const open = vi.fn();
  vi.stubGlobal('indexedDB', { open });
  const records = browserRecords();
  expect(await records.read(0)).toBeUndefined();
  const rules = readRules();
  rules.variables.example = { type: 'secret', value: 'private' };
  await records.replace(1, rules);
  records.close();
  await records.replace(2, readRules());
  expect(open).not.toHaveBeenCalled();
});

test('an open that completes after timeout only releases its database', async () => {
  vi.useFakeTimers();
  const close = vi.fn();
  const transaction = vi.fn();
  const request = { result: { close, transaction }, onsuccess: () => {} };
  vi.stubGlobal('indexedDB', { open: () => request });
  const records = browserRecords();
  const write = records.replace(3, readRules());
  await vi.runAllTimersAsync();
  await write;
  request.onsuccess();
  expect(close).toHaveBeenCalledTimes(1);
  expect(transaction).not.toHaveBeenCalled();
  expect(await records.read(3)).toBeUndefined();
  records.close();
});

test('a quota failure leaves the confirmed data with the account and no usable cache row', async () => {
  const transaction = vi.fn(() => { throw new DOMException('Storage full', 'QuotaExceededError'); });
  const request = { result: { transaction, close: vi.fn() }, onsuccess: () => {} };
  vi.stubGlobal('indexedDB', { open: () => request });
  const records = browserRecords();
  const write = records.replace(3, readRules());
  request.onsuccess();
  await write;
  expect(await records.read(3)).toBeUndefined();
  expect(transaction).toHaveBeenCalledTimes(2);
  records.close();
});

test('closing while IndexedDB opens cancels the deferred write and removes only its own session', async () => {
  const remove = vi.fn(() => ({ result: undefined }));
  const close = vi.fn();
  const tx = { objectStore: () => ({ delete: remove }), oncomplete: () => {} };
  const request = { result: { close, transaction: () => tx }, onsuccess: () => {} };
  vi.stubGlobal('indexedDB', { open: () => request });
  const records = browserRecords();
  const write = records.replace(1, readRules());
  records.close();
  request.onsuccess();
  await write;
  tx.oncomplete();
  expect(remove).toHaveBeenCalledTimes(1);
  expect(close).toHaveBeenCalledTimes(1);
  expect(await records.read(1)).toBeUndefined();
});
