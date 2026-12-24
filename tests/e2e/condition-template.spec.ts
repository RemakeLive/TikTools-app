import { expect, test } from '@playwright/test';
import { assertNoUnhandledCalls, countCalls, installFakeHost, openApp, readHostState } from './fixtures/tiktools-host.ts';
import { emptyState } from './fixtures/states.ts';
import { EVENT_KIND, ROUTE, RPC } from '../shared/index.ts';
import { translator } from '../../src/web/shared/i18n/test-message.ts';
import { isRecord } from '../unit/support/json.ts';

for (const [mobile, trigger] of [[false, EVENT_KIND.tiktokLike], [true, EVENT_KIND.liveLike]] as const) {
  test(`condition catalog saves an AND goal over a legacy OR group (${mobile ? 'mobile' : 'desktop'}, ${trigger})`, async ({ page }) => {
    if (mobile) await page.setViewportSize({ width: 390, height: 844 });
    const state = emptyState();
    const legacy = { path: 'event.data.count', operator: 'gte', value: '1' };
    state.automationSnapshot = {
      actions: [], actionTypes: [], plugins: [], eventTypes: [], translations: {},
      events: [{
        schemaVersion: 1, id: 'goal', name: 'Goal rule', enabled: false, trigger,
        filters: [], matchMode: 'or', anyOf: [[legacy]], cooldownMs: 0, cooldownScope: 'global', runMode: 'all', actionIds: [],
      }],
    };
    const capture = await installFakeHost(page, state);
    await openApp(page, ROUTE.automations);
    await page.locator('.automation-library tbody tr').filter({ hasText: 'Goal rule' }).click();
    const t = translator();
    const templates = page.getByRole('button', { name: t('automations.conditions.templates') });
    await templates.click();
    const catalog = page.getByRole('dialog', { name: t('automations.conditions.templatesTitle'), exact: true });
    await expect(catalog).toBeVisible();
    await catalog.getByRole('searchbox').fill('Room likes goal');
    await expect(catalog.locator('.condition-template__card')).toHaveCount(1);
    await catalog.getByRole('button', { name: t('automations.conditionPresets.likesGoalglobal') }).click();
    const title = t('automations.conditions.configure', { title: t('automations.conditionPresets.likesGoalglobal') });
    const dialog = page.getByRole('dialog', { name: title, exact: true });
    await dialog.locator('input').fill('9007199254740993');
    await expect(dialog.getByRole('button', { name: t('automations.conditions.apply'), exact: true })).toBeDisabled();
    await dialog.getByRole('button', { name: t('common.cancel'), exact: true }).click();
    await expect(dialog).not.toBeVisible();
    expect(await countCalls(page, RPC.automationUpdate)).toBe(0);
    await templates.click();
    await catalog.getByRole('button', { name: t('automations.conditionPresets.likesGoalglobal') }).click();
    await dialog.locator('input').fill('150');
    await dialog.getByRole('button', { name: t('automations.conditions.apply'), exact: true }).click();
    await expect(dialog).not.toBeVisible();
    const save = page.getByRole('button', { name: t('automations.editor.save'), exact: true });
    await save.click();
    // Verify the fake host's actual written snapshot, not only the editor draft.
    const saved = async () => {
      const events = (await readHostState(page)).automationSnapshot['events'];
      return Array.isArray(events) && isRecord(events[0]) ? events[0] : undefined;
    };
    const filters = [
      { path: 'event.data.aggregation.global.previous', operator: 'lt', value: '150' },
      { path: 'event.data.aggregation.global.total', operator: 'gte', value: '150' },
    ];
    await expect.poll(saved).toMatchObject({ trigger, matchMode: 'and', filters });
    expect((await saved())?.['anyOf'] ?? []).toEqual([]);
    // Close and reopen the record from the host-backed library.
    await page.locator('[data-guide="automation-editor-close"]').click();
    await expect(page.locator('.event-editor')).not.toBeVisible();
    await page.locator('.automation-library tbody tr').filter({ hasText: 'Goal rule' }).click();
    const values = page.locator('.event-editor').getByRole('textbox', { name: t('automations.conditions.value'), exact: true });
    await expect(values).toHaveCount(2);
    await expect(values.nth(0)).toHaveValue('150');
    await expect(values.nth(1)).toHaveValue('150');
    await expect.poll(saved).toMatchObject({ trigger, matchMode: 'and', filters });
    await assertNoUnhandledCalls(page);
    capture.assertClean();
  });
}
