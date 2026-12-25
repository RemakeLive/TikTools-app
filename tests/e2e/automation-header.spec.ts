import { expect, test } from '@playwright/test';
import { translator } from '../../src/web/shared/i18n/test-message.ts';
import { installFakeHost, openApp } from './fixtures/tiktools-host.ts';
import { emptyState } from './fixtures/states.ts';
import { ROUTE } from '../shared/index.ts';

test('the automation toolbar keeps search and creation accessible in a narrow panel', async ({ page }) => {
  const t = translator('es');
  await installFakeHost(page, emptyState(), { locale: 'es' });
  await openApp(page, ROUTE.automations);
  const toolbar = page.locator('.automation-library__toolbar');
  const search = toolbar.getByRole('searchbox');
  const create = toolbar.getByRole('button', { name: t('automations.library.newEvent') });
  await search.fill('test');
  for (const width of [782, 397, 320, 1440]) {
    await page.setViewportSize({ width, height: 760 });
    await expect(search).toBeVisible();
    await expect(search).toHaveValue('test');
    await expect(create).toBeVisible();
    await expect.poll(() => toolbar.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  }
});
