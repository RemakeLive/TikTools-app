import { translator } from '@/shared/i18n/test-message.ts';
import { flushPromises } from '@vue/test-utils';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { defineComponent } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';
import { useCapabilityStore } from '@/entities/runtime/model/capabilities-store.ts';
import { createFakeControlClient, createStoreHarness } from '@/shared/lib/testing/fake-control-client.ts';
import { activateLocale, i18n } from '@/shared/i18n/i18n.ts';
import { mountWithPlugins } from '@/shared/lib/testing/mount.ts';
import SettingsPage from '@/pages/settings/ui/SettingsPage.vue';
import { FIXTURE_ID, RPC, STORAGE_KEY } from '@tests/shared/index.ts';

const t = translator();

/** Every Cloud feature the host can announce; none of them may surface inside Settings. */
const announced = [RPC.integrationsConnections, RPC.bundlesPackagesPreflight, RPC.catalogItems];

async function mountPage(query = '', announce: string[] = []) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/settings', component: defineComponent({ render: () => null }) }],
  });
  await router.push(`/settings${query}`);
  const { client } = createFakeControlClient((method) => {
    if (method === RPC.rpcDiscover) return { methods: announce.map((name) => ({ name })) };
    return { globals: { commandPort: '46665' } };
  });
  const stores = createStoreHarness(client);
  if (announce.length > 0) await stores.use(() => useCapabilityStore()).refresh(FIXTURE_ID.testHost);
  const wrapper = mountWithPlugins(SettingsPage, {
    attachTo: document.body,
    global: { plugins: [router, ...stores.plugins] },
  });
  await flushPromises();
  return { wrapper, router };
}

type Wrapper = Awaited<ReturnType<typeof mountPage>>['wrapper'];
const tabNames = (wrapper: Wrapper) => wrapper.findAll('[role="tab"]').map((tab) => tab.text());
const selectedTab = (wrapper: Wrapper) => wrapper.get('[role="tab"][aria-selected="true"]').text();

// One shared mount serves the read-only and route-query tests: the query
// is reset to the general section after each such test. Tests that need
// announced capabilities or a locale switch still mount fresh, because
// those are fixed at mount time (capability refresh, persisted locale).
let shared: Awaited<ReturnType<typeof mountPage>>;

beforeAll(async () => {
  shared = await mountPage();
});

afterAll(() => {
  shared.wrapper.unmount();
});

async function showSection(section: string): Promise<void> {
  await shared.router.push(`/settings${section}`);
  await flushPromises();
}

// Reset even when an assertion fails mid-test, so one failure cannot
// cascade through the shared mount's later tests.
afterEach(async () => {
  await showSection('');
});

describe('SettingsPage', () => {
  it('opens the general section with the language picker and app updates', async () => {
    const { wrapper } = shared;
    expect(selectedTab(wrapper)).toBe(t('settingsLayout.labels.general'));
    expect(wrapper.get('[data-guide="settings-language"] h2').text()).toBe(t('settings.language.group'));
    expect(wrapper.get<HTMLInputElement>('#settings-language').element.value).toBe(t('menu.languages.en'));
    expect(wrapper.find('#app-update-automatic[role=switch]').exists()).toBe(true);
    expect(wrapper.get('#app-update-automatic').attributes('aria-label')).toBeTruthy();
  });

  it('keeps each guide on its named settings section and links descriptions to their controls', () => {
    const { wrapper } = shared;
    expect(wrapper.get('[role="tablist"]').attributes('aria-label')).toBe(t('settingsLayout.section'));
    const sections = wrapper.findAll('.settings-page__content > section');
    expect(sections.map(group => group.attributes('data-guide'))).toEqual([
      'settings-language', 'settings-appearance', 'settings-review', 'settings-updater',
    ]);
    for (const group of sections) {
      expect(group.get('h2').attributes('id')).toBeTruthy();
      expect(group.attributes('aria-labelledby')).toBe(group.get('h2').attributes('id'));
    }
    const language = wrapper.get('[data-guide="settings-language"]');
    const description = language.get('.settings-row__description');
    expect(description.text()).toBe(t('settingsLayout.scope.language'));
    expect(language.get('[role="group"]').attributes('aria-describedby')).toBe(description.attributes('id'));
  });

  it('lists only application-level sections as icon and label, without subtitles or a repeated heading', async () => {
    const { wrapper } = shared;
    expect(tabNames(wrapper)).toEqual([t('settingsLayout.labels.general'), t('settingsLayout.labels.account')]);
    expect(wrapper.findAll('[role="tab"] svg')).toHaveLength(2);
    expect(wrapper.find('h1, small, select').exists()).toBe(false);
  });

  it('keeps the account in Account & Cloud; technical details live in the diagnostics panel', async () => {
    const { wrapper } = shared;
    await showSection('?section=account');
    expect(selectedTab(wrapper)).toBe(t('settingsLayout.labels.account'));
    expect(wrapper.get('.settings-page__content h2').text()).toBe(t('account.group'));
    expect(wrapper.text()).not.toContain(t('settingsLayout.diagnostics'));
    await showSection('');
  });

  it('no longer hosts the areas that moved to their own pages', async () => {
    for (const section of ['', '?section=account', '?section=plugins', '?section=globals']) {
      const { wrapper } = await mountPage(section, announced);
      expect(wrapper.find('.plugin-update-policy, #plugin-update-policy-channel').exists()).toBe(false);
      expect(wrapper.find('.globals-editor').exists()).toBe(false);
      expect(wrapper.find('.cloud-overlays, .cloud-bundles, .cloud-connections').exists()).toBe(false);
      expect(wrapper.text()).not.toContain(t('packages.sources.allowSideload'));
      expect(wrapper.text()).not.toContain(t('settingsLayout.variables'));
      wrapper.unmount();
    }
  });

  it('falls back to General for sections that moved (the router redirects their links)', async () => {
    const { wrapper } = shared;
    for (const section of ['plugins', 'advanced', 'globals', 'updates', 'nonsense']) {
      await showSection(`?section=${section}`);
      expect(selectedTab(wrapper)).toBe(t('settingsLayout.labels.general'));
    }
    await showSection('');
  });

  it('changes the application language', async () => {
    const { wrapper } = await mountPage();
    await wrapper.get('#settings-language').trigger('click');
    await flushPromises();
    Array.from(document.querySelectorAll<HTMLElement>('[role="option"]'))
      .find((option) => option.querySelector('.base-search-select__label')?.textContent?.trim() === t('menu.languages.es'))
      ?.click();
    await vi.waitFor(() => expect(i18n.global.locale.value).toBe('es'));
    expect(localStorage.getItem(STORAGE_KEY.locale)).toBe('es');
    await activateLocale('en');
    wrapper.unmount();
  });
});

it('keeps synchronization controls out of account settings', async () => {
  const { wrapper } = shared;
  await showSection('?section=account');
  expect(wrapper.text()).not.toContain(t('sync.toggle'));
  expect(wrapper.findComponent({ name: 'CloudSyncEditor' }).exists()).toBe(false);
  await showSection('');
});

it('offers theme presets and color accents with visible swatches and persists selection', async () => {
  const { wrapper } = await mountPage();
  const { appThemePresets, appAccentColors } = await import('@/shared/lib/app-appearance.ts');
  const { applyAppTheme, currentAppAppearance } = await import('@/shared/lib/app-theme.ts');
  await wrapper.get('#settings-theme').trigger('click');
  await flushPromises();
  const themes = [...document.querySelectorAll<HTMLElement>('[role=option]')];
  expect(themes).toHaveLength(appThemePresets.length);
  expect(themes.every(option => !!option.querySelector('.settings-page__swatch'))).toBe(true);
  themes.find(option => option.textContent?.trim() === 'Emerald')?.click();
  await flushPromises();
  await wrapper.get('#settings-accent').trigger('click');
  await flushPromises();
  const accents = [...document.querySelectorAll<HTMLElement>('[role=option]')];
  expect(accents).toHaveLength(appAccentColors.length + 1);
  accents.find(option => option.textContent?.trim() === 'Violet')?.click();
  await flushPromises();
  expect(currentAppAppearance()).toEqual({ preset: 'emerald', accent: '#7c3aed' });
  expect(document.documentElement.style.getPropertyValue('--color-accent')).toBe('#7c3aed');
  wrapper.unmount();
  applyAppTheme('dark');
  localStorage.removeItem('tiktools-appearance-v1');
  localStorage.removeItem('tiktok-live-theme');
});

it('keeps appearance controls available in standalone and embedded demos', async () => {
  const root = document.documentElement;
  root.setAttribute('data-demo', '');
  try {
    const standalone = await mountPage();
    expect(standalone.wrapper.find('#settings-theme').exists()).toBe(true);
    standalone.wrapper.unmount();

    root.setAttribute('data-demo-frame', 'true');
    const framed = await mountPage();
    expect(framed.wrapper.find('#settings-theme').exists()).toBe(true);
    framed.wrapper.unmount();
  } finally {
    root.removeAttribute('data-demo-frame');
    root.removeAttribute('data-demo');
  }
});
