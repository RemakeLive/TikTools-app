import { expect } from '@playwright/test';
import { test } from './fixture.ts';

const task = { id: 'stream-task', schema: 'task/v1' };
const path = 'documents/' + task.id;
const document = (title: string) => ({ schema: task.schema, title, done: false });
const original = 'Check the stream setup';
const saved = 'Test microphone';
const concurrent = 'Check stream lighting';

test('Manager reviews edits, preserves conflicts and recovers the latest private revision', async ({
  page, startBackend,
}) => {
  const source = await startBackend('original');
  const web = await source.manager([task]);
  const put = (expected_revision: number, title: string) =>
    source.request('creator', path, 'PUT', JSON.stringify({ expected_revision, document: document(title) }));
  const dialog = page.getByRole('dialog');
  const title = dialog.getByRole('textbox', { name: 'Task title' });
  const review = dialog.getByRole('button', { name: 'Review changes' });
  const save = dialog.getByRole('button', { name: 'Save changes' });
  async function openEditor() {
    await page.getByRole('button', { name: 'Edit documents' }).click();
    await dialog.getByRole('button', { name: task.id }).click();
  }

  let blocked = 0;
  await page.route('**/*', async route => {
    const request = route.request();
    if (new URL(request.url()).origin === web && !await request.headerValue('authorization')) {
      return route.continue();
    }
    blocked++;
    return route.abort();
  });

  await test.step('Load the signed catalog and an owner-scoped task', async () => {
    expect((await put(0, original)).status).toBe(200);
    expect((await source.request('viewer', path)).status).toBe(404);
    await page.goto(web);
    await expect(page.getByText('demo-clock', { exact: true })).toBeVisible();
    await expect(page.getByText('fixture · 1.2.3')).toBeVisible();
    await openEditor();
    await expect(title).toHaveValue(original);
  });

  await test.step('Review leaves the server untouched until save', async () => {
    await title.fill(saved);
    await review.click();
    const before = await source.request('creator', path);
    expect(await before.json()).toMatchObject({ revision: 1, document: document(original) });
    await save.click();
    await expect(dialog.getByRole('status')).toHaveText('Saved revision 2.');
    await dialog.getByRole('button', { name: 'Close editor' }).click();
    await openEditor();
    await expect(title).toHaveValue(saved);
  });

  await test.step('A stale draft survives until explicitly discarded', async () => {
    const draft = 'Unsaved local draft';
    await title.fill(draft);
    expect((await put(2, concurrent)).status).toBe(200);
    await review.click();
    await save.click();
    await expect(dialog.getByRole('alert')).toContainText('This document changed after you opened it.');
    await expect(title).toHaveValue(draft);
    await dialog.getByRole('button', { name: 'Compare with saved' }).click();
    await expect(dialog.getByText(concurrent)).toBeVisible();
    await dialog.getByRole('button', { name: 'Discard draft and load saved revision' }).click();
    await expect(title).toHaveValue(concurrent);
  });

  await test.step('Restore into an empty store without changing revisions or ownership', async () => {
    const backup = await source.request('creator', 'backup');
    expect(backup.status).toBe(200);
    const body = await backup.text();
    const target = await startBackend('recovery');
    const restore = () => target.request('creator', 'backup', 'POST', body);
    const foreign = await target.request('viewer', 'backup', 'POST', body);
    expect(foreign.status).toBe(422);
    expect((await restore()).status).toBe(201);
    expect((await restore()).status).toBe(409);
    expect((await target.request('viewer', path)).status).toBe(404);
    const recovered = await target.request('creator', path);
    expect(await recovered.json()).toEqual({ id: task.id, revision: 3, document: document(concurrent) });
  });
  expect(blocked).toBe(0);
});
