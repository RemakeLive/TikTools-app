import { expect, test } from '@playwright/test';
import { TIKTOK_PROVIDER_ID } from '../../src/automation/live-topics.ts';
import { translator } from '../../src/web/shared/i18n/test-message.ts';
import { EVENT_KIND, ROUTE, RPC } from '../shared/index.ts';
import { assertNoUnhandledCalls, installFakeHost, openApp, readHostState } from './fixtures/tiktools-host.ts';
import { emptyState } from './fixtures/states.ts';

for (const locale of ['es', 'en'] as const) {
  test(`editing a scoped rule preserves its provider through save (${locale})`, async ({ page }) => {
    if (locale === 'es') await page.setViewportSize({ width: 360, height: 780 });
    const state = emptyState();
    const provider = { path: 'event.platform', operator: 'eq', value: TIKTOK_PROVIDER_ID };
    const comment = { path: 'event.data.comment', operator: 'starts-with', value: '!points' };
    const name = 'Audience points';
    const t = translator(locale);
    state.automationSnapshot = {
      actions: [], plugins: [], actionTypes: [], eventTypes: [], translations: {},
      events: [{
        schemaVersion: 1, id: 'points-chat', name, enabled: false, trigger: EVENT_KIND.liveChat,
        filters: [comment], anyOf: [[provider]], matchMode: 'or',
        cooldownMs: 0, cooldownScope: 'user', runMode: 'all', actionIds: [],
      }],
    };
    const capture = await installFakeHost(page, state, { locale });
    const editor = page.locator('.event-editor');
    const button = (key: string) => editor.getByRole('button', { name: t(key), exact: true });

    await test.step('show the scope in the library and fit the editor', async () => {
      await openApp(page, ROUTE.automations);
      const row = page.locator('.automation-library tbody tr').filter({ hasText: name });
      await expect(row).toContainText(t('automations.event.nativeScope'));
      await row.click();
      await expect(editor.locator('.event-editor__provider')).toContainText(t('automations.event.nativeScope'));
      const overflow = await editor.locator('.event-editor__body').evaluate(node => node.scrollWidth - node.clientWidth);
      expect(overflow).toBeLessThanOrEqual(1);
    });

    await test.step('cancel a scope change without writing', async () => {
      await button('automations.event.widen').click();
      const confirmation = page.getByRole('dialog', { name: t('automations.event.widen'), exact: true });
      await expect(confirmation).toContainText(EVENT_KIND.liveChat);
      await page.keyboard.press('Escape');
      await expect(confirmation).toHaveCount(0);
      await expect(button('automations.editor.save')).toBeDisabled();
    });

    await test.step('change the chat filter and inspect the saved rule', async () => {
      await editor.locator('.condition-builder__value input').fill('!score');
      await button('automations.editor.save').click();
      await expect(button('automations.editor.save')).toBeDisabled();
      const host = await readHostState(page);
      expect(host.calls.filter(call => call.method === RPC.automationUpdate)).toHaveLength(1);
      expect(host.automationSnapshot.events).toMatchObject([{
        trigger: EVENT_KIND.liveChat, filters: [{ ...comment, value: '!score' }], anyOf: [[provider]], matchMode: 'or',
      }]);
      await assertNoUnhandledCalls(page);
      capture.assertClean();
    });
  });
}
