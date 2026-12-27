import { expect, test } from 'bun:test';
import { trialStore } from '../../../scripts/ci/forge-store-trial.ts';

test('a reader cannot replace an object and metadata reads transfer no payload', async () => {
  const store = trialStore();
  const url = `${store.endpoint}/${store.bucket}/unit`;
  try {
    store.begin('writer');
    expect((await fetch(url, { method: 'PUT', body: 'abc' })).status).toBe(200);

    store.begin('reader');
    expect((await fetch(url, { method: 'PUT', body: 'xyz' })).status).toBe(403);
    expect((await fetch(url, { method: 'HEAD' })).status).toBe(200);
    expect((await fetch(url + '-missing')).status).toBe(404);
    expect(await (await fetch(url)).text()).toBe('abc');
    expect(store.report()).toEqual({
      objects: 1, bytes: 3, heads: 1, puts: 1, hits: 1, misses: 1, read: 3, written: 0,
    });
  } finally {
    await store.stop();
  }
});

test('a writer stays inside the disposable bucket and its total byte limit', async () => {
  const store = trialStore(4);
  const url = `${store.endpoint}/${store.bucket}/unit`;
  try {
    store.begin('writer');
    const write = { method: 'PUT', body: 'abc' };
    expect((await fetch(store.endpoint + '/outside/unit', write)).status).toBe(403);
    expect((await fetch(url, write)).status).toBe(200);
    expect((await fetch(url + '-second', write)).status).toBe(507);
    expect(store.report()).toMatchObject({ objects: 1, bytes: 3, written: 3 });
  } finally {
    await store.stop();
  }
});
