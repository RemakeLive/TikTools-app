import { expect, test, type Page } from '@playwright/test';
import { signIn } from './workspace.ts';

function cachedSessions(page: Page) {
  return page.evaluate(async () => {
    const name = 'tiktools-web-automations';
    if (!(await indexedDB.databases()).some(database => database.name === name)) return 0;
    return new Promise<number>((resolve, reject) => {
      const request = indexedDB.open(name);
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        const count = db.transaction('workspaces').objectStore('workspaces').index('revision').count();
        count.onsuccess = () => resolve(count.result);
        count.onerror = () => reject(count.error);
        db.close();
      };
    });
  });
}

test('the browser cache isolates concurrent tabs and drops only the signed-out session', async ({ page }) => {
  await signIn(page);
  await expect.poll(() => cachedSessions(page)).toBe(1);
  const other = await page.context().newPage();
  try {
    await signIn(other);
    await expect.poll(() => cachedSessions(page)).toBe(2);
    await other.getByRole('button', { name: 'Sign out' }).click();
    await expect.poll(() => cachedSessions(page)).toBe(1);
    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect.poll(() => cachedSessions(page)).toBe(0);
  } finally {
    await other.close();
  }
});
