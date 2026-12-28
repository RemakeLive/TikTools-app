import { expect, test } from '@playwright/test';
import { assertNoUnhandledCalls, countCalls, installFakeHost, openApp, readHostState } from './fixtures/tiktools-host.ts';
import { emptyState } from './fixtures/states.ts';
import { EVENT_KIND, ROUTE, RPC } from '../shared/index.ts';
import { translator } from '../../src/web/shared/i18n/test-message.ts';
import { fieldsForEventType } from '../../src/automation/event-registry.ts';
import { isRecord } from '../unit/support/json.ts';

test('chat command templates choose a prefix by keyboard and save a complete command on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const state = emptyState();
  state.automationSnapshot = {
    actions: [], actionTypes: [], plugins: [], eventTypes: [], translations: {},
    events: [{
      schemaVersion: 1, id: 'commands', name: 'Command rule', enabled: false, trigger: EVENT_KIND.liveChat,
      filters: [], cooldownMs: 0, cooldownScope: 'global', runMode: 'all', actionIds: [],
    }],
  };
  const locale = 'es';
  const t = translator(locale);
  const capture = await installFakeHost(page, state, { locale });
  await openApp(page, ROUTE.automations);
  await page.locator('.automation-library tbody tr').filter({ hasText: 'Command rule' }).click();
  const saved = async () => {
    const events = (await readHostState(page)).automationSnapshot['events'];
    return Array.isArray(events) && isRecord(events[0]) ? events[0] : undefined;
  };
  async function selectPreset(preset: string) {
    await page.getByRole('button', { name: t('automations.conditions.templates') }).click();
    const catalog = page.getByRole('dialog', { name: t('automations.conditions.templatesTitle'), exact: true });
    await catalog.getByRole('searchbox').fill('/');
    const title = t('automations.conditionPresets.' + preset);
    await catalog.getByRole('button', { name: title, exact: true }).click();
    return page.getByRole('dialog', { name: t('automations.conditions.configure', { title }), exact: true });
  }
  const save = page.getByRole('button', { name: t('automations.editor.save'), exact: true });
  const apply = { name: t('automations.conditions.apply'), exact: true };
  await test.step('Select slash with the arrow key', async () => {
    const dialog = await selectPreset('chatCommandPrefix');
    await expect(dialog.getByRole('radio')).toHaveCount(7);
    await expect(dialog.getByRole('radio', { name: '!' })).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await expect(dialog.getByRole('radio', { name: '/' })).toBeChecked();
    await dialog.getByRole('button', apply).click();
    await save.click();
    await expect.poll(saved).toMatchObject({ filters: [{ path: 'event.data.prefix', operator: 'eq-text', value: '/' }] });
  });
  await test.step('Require a name and store two exact conditions in place of the prefix rule', async () => {
    const dialog = await selectPreset('chatCommand');
    await dialog.getByRole('textbox').fill('/');
    await expect(dialog.getByRole('button', apply)).toBeDisabled();
    await expect(dialog.getByRole('status').filter({ hasText: t('automations.conditionPresets.invalidCommand') })).toBeVisible();
    await dialog.getByRole('textbox').fill('/Play');
    await dialog.getByRole('button', apply).click();
    await save.click();
    await expect.poll(saved).toMatchObject({ matchMode: 'and', filters: [
      { path: 'event.data.prefix', operator: 'eq-text', value: '/' },
      { path: 'event.data.command', operator: 'eq-text', value: 'play' },
    ] });
  });
  await assertNoUnhandledCalls(page);
  capture.assertClean();
});

for (const [mobile, trigger, locale] of [
  [false, EVENT_KIND.liveLike, 'en'],
  [true, EVENT_KIND.liveLike, 'en'],
  [true, EVENT_KIND.liveLike, 'es'],
  [false, EVENT_KIND.liveLike, 'ja'],
  [true, EVENT_KIND.liveLike, 'fr'],
  [false, EVENT_KIND.liveLike, 'pt'],
  [true, EVENT_KIND.liveLike, 'zh'],
] as const) {
  test(`condition catalog saves an AND goal over a legacy OR group (${mobile ? 'mobile' : 'desktop'}, ${trigger}, ${locale})`, async ({ page }) => {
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
    const capture = await installFakeHost(page, state, { locale });
    await openApp(page, ROUTE.automations);
    await expect(page.locator('html')).toHaveAttribute('lang', locale);
    await page.locator('.automation-library tbody tr').filter({ hasText: 'Goal rule' }).click();
    const t = translator(locale);
    const templates = page.getByRole('button', { name: t('automations.conditions.templates') });
    await templates.click();
    const catalog = page.getByRole('dialog', { name: t('automations.conditions.templatesTitle'), exact: true });
    await expect(catalog).toBeVisible();
    await catalog.getByRole('searchbox').fill(t('automations.conditionPresets.likesGoalglobal'));
    await expect(catalog.locator('.condition-template__card')).toHaveCount(1);
    await catalog.getByRole('button', { name: t('automations.conditionPresets.likesGoalglobal') }).click();
    const title = t('automations.conditions.configure', { title: t('automations.conditionPresets.likesGoalglobal') });
    const dialog = page.getByRole('dialog', { name: title, exact: true });
    await expect(dialog.getByText(t('automations.conditions.templatesLead'))).toBeVisible();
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
    const goalFields = page.locator('.event-editor .condition-builder__field input');
    await expect(goalFields).toHaveCount(2);
    // Compare the registered English fallback or the translated host label.
    const fields = fieldsForEventType(trigger);
    for (const [index, filter] of filters.entries()) {
      const label = fields.find(field => field.path === filter.path)?.label;
      expect(label).toBeDefined();
      const expected = label && (locale === 'en' ? label.default : t(label.i18key));
      expect(expected).toBeTruthy();
      await expect(goalFields.nth(index)).toHaveValue(expected ?? '');
    }
    await expect(page.getByRole('textbox', { name: t('automations.conditions.customPath') })).toHaveCount(0);
    const values = page.locator('.event-editor').getByRole('textbox', { name: t('automations.conditions.value'), exact: true });
    await expect(values).toHaveCount(2);
    await expect(values.nth(0)).toHaveValue('150');
    await expect(values.nth(1)).toHaveValue('150');
    await expect.poll(saved).toMatchObject({ trigger, matchMode: 'and', filters });
    await assertNoUnhandledCalls(page);
    capture.assertClean();
  });
}

test('gift and viewer templates persist the selected literal rather than the displayed label', async ({ page }) => {
  const state = emptyState();
  state.gifts = [{ id: '1', name: 'Rose', diamondCount: 1 }, { id: '2', name: 'Galaxy', diamondCount: 1000 }];
  state.leaderboard = [{
    uniqueId: 'alice', nickname: 'Alice Example', points: 120, level: 2, isSubscriber: false,
    totalChats: 40, totalCoins: 10, totalLikes: 5, totalShares: 1, firstSeen: 1, lastSeen: 1,
  }];
  state.automationSnapshot = {
    actions: [], actionTypes: [], plugins: [], eventTypes: [], translations: {},
    events: [{
      schemaVersion: 1, id: 'gift-rule', name: 'Gift rule', enabled: false, trigger: EVENT_KIND.liveGift,
      filters: [], cooldownMs: 0, cooldownScope: 'global', runMode: 'all', actionIds: [],
    }],
  };
  const capture = await installFakeHost(page, state);
  await openApp(page, ROUTE.automations);
  await page.locator('.automation-library tbody tr').filter({ hasText: 'Gift rule' }).click();
  const t = translator();
  const templates = page.getByRole('button', { name: t('automations.conditions.templates') });
  const catalog = page.getByRole('dialog', { name: t('automations.conditions.templatesTitle'), exact: true });
  const save = page.getByRole('button', { name: t('automations.editor.save'), exact: true });
  const saved = async () => {
    const events = (await readHostState(page)).automationSnapshot['events'];
    return Array.isArray(events) && isRecord(events[0]) ? events[0] : undefined;
  };
  for (const [preset, parameter, search, option, path, value] of [
    ['specificGift', 'gift', 'Galaxy', /Galaxy/, 'event.data.giftName', 'Galaxy'],
    ['specificViewer', 'viewer', 'Alice', /Alice Example/, 'event.user.uniqueId', 'alice'],
  ] as const) {
    await templates.click();
    const presetName = t('automations.conditionPresets.' + preset);
    await catalog.getByRole('button', { name: presetName, exact: true }).click();
    const dialog = page.getByRole('dialog', { name: t('automations.conditions.configure', { title: presetName }), exact: true });
    const picker = dialog.getByRole('combobox', { name: t('automations.conditionPresets.' + parameter) });
    await picker.fill(search);
    await dialog.getByRole('option', { name: option }).click();
    await dialog.getByRole('button', { name: t('automations.conditions.apply'), exact: true }).click();
    await expect(dialog).not.toBeVisible();
    await save.click();
    await expect.poll(saved).toMatchObject({ filters: [{ path, operator: preset === 'specificViewer' ? 'eq-text' : 'eq', value }] });
  }
  // The catalog also supports provider values that are not in the local
  // gift catalog or leaderboard. Committing a custom query must keep the
  // literal rather than the previous selection or a display label.
  for (const [preset, parameter, typed, path] of [
    ['specificGift', 'gift', 'Unlisted gift', 'event.data.giftName'],
    ['specificViewer', 'viewer', 'twitch:123456', 'event.user.uniqueId'],
  ] as const) {
    await templates.click();
    const presetName = t('automations.conditionPresets.' + preset);
    await catalog.getByRole('button', { name: presetName, exact: true }).click();
    const dialog = page.getByRole('dialog', { name: t('automations.conditions.configure', { title: presetName }), exact: true });
    const picker = dialog.getByRole('combobox', { name: t('automations.conditionPresets.' + parameter) });
    const apply = dialog.getByRole('button', { name: t('automations.conditions.apply'), exact: true });
    await picker.fill(typed);
    await picker.press('Enter');
    await expect(apply).toBeEnabled();
    await apply.click();
    await expect(dialog).not.toBeVisible();
    await save.click();
    await expect.poll(saved).toMatchObject({ filters: [{ path, operator: preset === 'specificViewer' ? 'eq-text' : 'eq', value: typed }] });
  }
  await assertNoUnhandledCalls(page);
  capture.assertClean();
});
