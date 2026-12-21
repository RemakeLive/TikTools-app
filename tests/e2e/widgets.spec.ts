import { translator } from '../../src/web/shared/i18n/test-message.ts';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { assertNoUnhandledCalls, installFakeHost, openApp, readHostState } from './fixtures/tiktools-host.ts';
import { sonicboomDescriptor, sonicboomStatus } from './fixtures/plugins.ts';
import { emptyState } from './fixtures/states.ts';
import { RPC } from '../shared/index.ts';

const t = translator();

async function openOverlays(page: Page): Promise<void> {
  await test.step('open the overlays page with the seeded documents', async () => {
    await installFakeHost(page, emptyState(), { theme: 'dark' });
    await openApp(page);
    await page.getByRole('link', { name: t('navigation.gateway'), exact: true }).click();
    await expect(page.getByRole('button', { name: /Gift alert/ })).toBeVisible();
  });
}

test('edits a widget template, saves it, and copies its OBS url', async ({ page }) => {
  await openOverlays(page);

  await test.step('open the gift document template', async () => {
    await page.getByRole('button', { name: /Gift alert/ }).click();
    const template = page.locator('textarea');
    await expect(template).toHaveValue(/sent \{\{ gift \}\}/);
  });

  await test.step('edit the template and save it through the host', async () => {
    await page.locator('textarea').fill('<template><p>Thanks {{ name }}!</p></template>');
    await page.getByRole('button', { name: t('overlays.editor.save'), exact: true }).click();
    await expect(page.getByText(t('overlays.editor.saved'), { exact: true })).toBeVisible();
    const calls = (await readHostState(page)).calls;
    const saved = calls.filter((call) => call.method === RPC.widgetsDocumentsSave);
    expect(saved).toHaveLength(1);
    expect(String(saved[0]?.params.template)).toContain('Thanks {{ name }}!');
  });

  await test.step('switching away and back keeps the saved template', async () => {
    await page.getByRole('button', { name: /Chat message/ }).click();
    await expect(page.locator('textarea')).toHaveValue(/chat-list|: {{ message }}/);
    await page.getByRole('button', { name: /Gift alert/ }).click();
    await expect(page.locator('textarea')).toHaveValue(/Thanks \{\{ name \}\}!/);
  });

  await test.step('copy the OBS url through the host', async () => {
    await page.getByRole('button', { name: t('overlays.source.copy'), exact: true }).click();
    await expect(page.getByRole('button', { name: t('overlays.source.copied'), exact: true })).toBeVisible();
    const calls = (await readHostState(page)).calls;
    expect(calls.some((call) => call.method === RPC.widgetsCopyDocumentUrl)).toBe(true);
  });

  await assertNoUnhandledCalls(page);
});


test('Gateway displays missing and ready status and preserves the widget draft between tabs', async ({ page }) => {
  await openOverlays(page);
  await page.locator('textarea').fill('<template><p>Unsaved widget</p></template>');
  await page.getByRole('tab', { name: t('overlays.gateway.integrations') }).click();
  await expect(page.getByText(t('overlays.gateway.states.missing'), { exact: true })).toBeVisible();
  await expect(page.getByText(t('overlays.gateway.obsWidgets'), { exact: true })).toBeVisible();

  await page.evaluate(() => {
    window.__TIKTOOLS_E2E_STATE__.widgetsStatus = { state: 'ready', port: 17452, error: null };
  });
  await page.getByRole('button', { name: t('overlays.gateway.refresh') }).click();
  await expect(page.getByText(t('overlays.gateway.states.ready', { port: 17452 }), { exact: true })).toBeVisible();

  await page.getByRole('tab', { name: t('overlays.widgets') }).click();
  await expect(page.locator('textarea')).toHaveValue(/Unsaved widget/);
  await assertNoUnhandledCalls(page);
});

for (const section of ['widgets', 'integrations']) {
  test(`missing Event Gateway opens official review from ${section} without installing`, async ({ page }) => {
    await openOverlays(page);
    await expect(page.getByText(t('overlays.gateway.recommended'))).toBeVisible();
    if (section === 'integrations') {
      await page.getByRole('tab', { name: t('overlays.gateway.integrations') }).click();
    }
    await page.getByRole('button', { name: t('overlays.gateway.find') }).click();
    await expect.poll(async () => (await readHostState(page)).calls.find(call =>
      call.method === 'registry.package' && call.params.id === 'tiktools.event-gateway',
    )?.params.registry).toBe('official');
    expect((await readHostState(page)).calls.some(call => call.method === RPC.pluginsPackagesInstall)).toBe(false);
    await assertNoUnhandledCalls(page);
  });
}

test('an installed Event Gateway opens its local plugin details without querying the registry', async ({ page }) => {
  const state = emptyState();
  state.widgetsStatus = { state: 'ready', port: 17452, error: null };
  state.automationSnapshot.plugins = [sonicboomStatus({
    descriptor: sonicboomDescriptor({
      id: 'tiktools.event-gateway', name: { default: 'Event Gateway', i18key: '' }, hasSettings: false,
    }),
  })];
  await installFakeHost(page, state, { theme: 'dark' });
  await openApp(page);
  await page.getByRole('link', { name: t('navigation.gateway'), exact: true }).click();
  await page.getByRole('tab', { name: t('overlays.gateway.integrations') }).click();
  await page.getByRole('button', { name: t('overlays.gateway.manage') }).click();
  await expect(page.getByRole('heading', { name: 'Event Gateway', exact: true })).toBeVisible();
  expect((await readHostState(page)).calls.some(call => call.method === 'registry.package')).toBe(false);
  await assertNoUnhandledCalls(page);
});
