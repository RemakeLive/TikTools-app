import { expect, test } from '@playwright/test';

test('the phone leaderboard keeps global ranks, filters totals and leaves scoring rules reachable', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 566 });
  await page.goto('/remakelive-studio/demo/?scenario=points&locale=en');
  const board = page.locator('[data-guide="points-leaderboard"]');
  const rows = board.locator('tbody tr');
  const scores = board.locator('.leaderboard-table__metrics strong');

  await test.step('move between the first and last viewers without hiding a row under the header', async () => {
    await expect(rows).toHaveCount(6);
    const grid = board.locator('.base-table');
    await expect.poll(() => grid.evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0);
    await grid.press('End');
    await expect(rows.last()).toHaveAttribute('aria-selected', 'true');
    await expect(rows.last()).toBeInViewport({ ratio: 0.95 });
    await grid.press('Home');
    await expect(rows.first()).toHaveAttribute('aria-selected', 'true');
    await expect.poll(() => grid.evaluate(el => el.scrollTop)).toBe(0);
  });

  await test.step('filter without renumbering and retain access to the row menu', async () => {
    const search = board.getByRole('searchbox');
    await search.fill('milo');
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toContainText('#2');
    await expect(scores).toHaveText(['85', '85', '85']);
    await expect(rows.getByRole('button')).toBeInViewport();
    await search.fill('unmatched');
    await board.getByRole('button', { name: 'Clear search' }).click();
    await expect(search).toBeFocused();
    await expect(rows).toHaveCount(6);
  });

  await test.step('reach the rates and save changes below the table', async () => {
    const rules = page.locator('[data-guide="points-rules"]');
    await rules.locator('#points-currency').fill('Stars');
    await rules.getByRole('button', { name: 'Save rules', exact: true }).click();
    await expect(board.getByRole('columnheader', { name: 'Stars' })).toHaveCount(1);
    await expect.poll(() => rules.evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0);
    await expect.poll(() => rules.evaluate(el => el.scrollHeight - el.clientHeight)).toBe(0);
  });
});
