import { expect } from '@playwright/test';
import { test } from './fixture.ts';

const id = 'alert-overlay';
const path = 'documents/' + id;
const localId = 'Existing_Alert';

function overlay(text: string, local_id = localId) {
  const layers = [{ id: 'title', component: 'headline', text }];
  const stage = { version: 1, width: 1280, height: 720, scenes: [{ id: 'opening', layers }] };
  return { schema: 'overlay/v1', local_id, stage };
}

test('overlay recovery retains the local source ID and rejects stale or foreign checkpoints', async ({
  startBackend,
}) => {
  const server = await startBackend('original');
  const put = (expected_revision: number, document: ReturnType<typeof overlay>) =>
    server.request('creator', path, 'PUT', JSON.stringify({ expected_revision, document }));
  const initial = overlay('Welcome to the stream');

  await test.step('Create the original source and save a private checkpoint', async () => {
    expect((await put(0, initial)).status).toBe(200);
    expect((await put(1, overlay('Changed', 'Different_ID'))).status).toBe(409);
  });

  const snapshot = await server.request('creator', 'backup');
  expect(snapshot.status).toBe(200);
  const backup = await snapshot.json();
  const restore = (expected_revision: number, owner: 'creator' | 'viewer' = 'creator') =>
    server.request(owner, path, 'POST', JSON.stringify({ backup, source_revision: 1, expected_revision }));

  await test.step('Only a current, owned checkpoint can replace the live revision', async () => {
    const edited = overlay('Updated alert');
    expect((await put(1, edited)).status).toBe(200);
    expect((await restore(2, 'viewer')).status).toBe(422);
    expect((await restore(1)).status).toBe(409);
    const current = await server.request('creator', path);
    expect(await current.json()).toEqual({ id, revision: 2, document: edited });
  });

  await test.step('Restore in place and refuse a duplicate confirmation', async () => {
    expect((await restore(2)).status).toBe(200);
    expect((await restore(2)).status).toBe(409);
    const reopened = await server.request('creator', path);
    expect(await reopened.json()).toEqual({ id, revision: 3, document: initial });
  });
});
