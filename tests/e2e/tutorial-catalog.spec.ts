import { expect, test } from '@playwright/test';
import { testMessage } from '../../src/web/shared/i18n/test-message.ts';
import { ROUTE } from '../shared/index.ts';
import { emitPush, installFakeHost, openApp } from './fixtures/tiktools-host.ts';
import { emptyState } from './fixtures/states.ts';

const t = (key: string) => testMessage('es', key);

for (const width of [390, 768, 1280]) {
  test(`the real guide dialog fits category cards and steps at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 820 });
    await installFakeHost(page, emptyState(), { locale: 'es' });
    await openApp(page, ROUTE.connections);
    await emitPush(page, { type: 'shell-menu-action', id: 'help:guides' });
    const dialog = page.getByRole('dialog', { name: t('guides.catalog.title') });
    const categories = dialog.locator('.tutorial-catalog__category-card');
    await expect(categories.first()).toBeVisible();
    const overflow = await categories.evaluateAll(cards => cards.some(
      el => el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1,
    ));
    expect(overflow).toBe(false);
    await categories.filter({ hasText: t('guides.catalog.tags.feed') }).click();
    await dialog.locator('[data-tutorial-id="feed"]').click();
    const steps = dialog.locator('.rm-tutorial-steps button');
    await steps.first().press('End');
    await expect(steps.last()).toBeFocused();
    await expect(steps.last()).toHaveAttribute('aria-current', 'step');
    await expect(dialog.locator('.rm-tutorial-preview__panel')).toBeVisible();
    expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  });
}
