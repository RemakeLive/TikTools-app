import { expect, test } from '@playwright/test';
import { assertNoUnhandledCalls, countCalls, installFakeHost, openApp } from './fixtures/tiktools-host.ts';
import { emptyState } from './fixtures/states.ts';
import { ACTION_TYPE, EVENT_KIND, ROUTE, RPC } from '../shared/index.ts';
import { actionType, text } from '../unit/support/automation.ts';
import { translator } from '../../src/web/shared/i18n/test-message.ts';

test('a linked action completes literal paths and keeps late secrets masked', async ({ page }) => {
  const state = emptyState();
  state.announcedMethods = [RPC.globalsTypedList, RPC.globalsTypedReplace];
  state.typedGlobals = { zeta: { type: 'secret', value: 'private-editor-test-value' } };
  for (let i = 0; i < 75; i++) state.typedGlobals['key' + i] = { type: 'text', value: '' };
  state.automationSnapshot = {
    actions: [{ schemaVersion: 2, id: 'a1', name: 'Gift log', enabled: true, typeId: ACTION_TYPE.coreLog, config: { message: '' } }],
    events: [{
      schemaVersion: 1, id: 'ev1', name: 'Gift event', enabled: true, trigger: EVENT_KIND.tiktokGift, filters: [],
      cooldownMs: 0, cooldownScope: 'user', runMode: 'all', actionIds: ['a1'],
    }],
    plugins: [], eventTypes: [], translations: {},
    actionTypes: [actionType({
      id: ACTION_TYPE.coreLog,
      title: text('Log'),
      fields: [{ key: 'message', label: text('Message'), kind: 'text', template: true, value: '' }],
    })],
  };
  const capture = await installFakeHost(page, state);
  await openApp(page, ROUTE.automations);
  await page.getByText(translator()('automations.library.actions') + ' (1)', { exact: true }).click();
  await page.locator('.automation-library tbody tr').filter({ hasText: 'Gift log' }).click();
  const field = page.getByRole('combobox', { name: 'Message' });
  await field.fill('Gift {{ event.data.repeatC');
  await expect(page.getByRole('option', { name: /event.data.repeatCount/ })).toBeVisible();
  await field.press('Enter');
  await expect(field).toHaveValue('Gift {{ event.data.repeatCount }}');
  await field.press('Control+z');
  await expect(field).toHaveValue('Gift {{ event.data.repeatC');

  expect(await countCalls(page, RPC.globalsList)).toBe(0);
  await field.fill('Saved {{ globals.z');
  await expect(page.getByRole('option', { name: /globals.zeta/ })).toContainText('••••');
  await expect(page.locator('body')).not.toContainText('private-editor-test-value');
  await field.press('Enter');
  await expect(field).toHaveValue('Saved {{ globals.zeta }}');
  await field.press('ArrowLeft');
  await field.press('ArrowLeft');
  await expect(page.getByRole('status').filter({ hasText: 'globals.zeta' })).toContainText('••••');
  await expect(page.locator('body')).not.toContainText('private-editor-test-value');
  await field.press('Tab');
  await expect(field).not.toBeFocused();
  expect(await countCalls(page, RPC.globalsTypedList)).toBe(1);
  await assertNoUnhandledCalls(page);
  capture.assertClean();
});
