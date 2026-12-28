<script setup lang="ts">
import { PRODUCT_NAME } from '@/shared/lib/product.ts';
import { ownerIpc } from '@/shared/api/owner-ipc.ts';
import { useHostedWorkspace } from '@/shared/model/hosted-workspace.ts';
import IconLogOut from '@/shared/ui/icon/icons/IconLogOut.vue';
import { menuAccessoryKey } from '@/shared/ui/menu/accessory.ts';
import { computed, inject, markRaw, onScopeDispose, ref, useTemplateRef, watch, type Component } from 'vue';
import { useI18n } from 'vue-i18n';
import { isConnectionBusy } from '@/entities/connection/lib/connection-status.ts';
import { supportedLocales, type Locale } from '@/shared/i18n/i18n.ts';
import { localeLabel } from '@/shared/i18n/locale-label.ts';
import { currentAppTheme } from '@/shared/lib/app-theme.ts';
import WebResourceLink from '@/web-app/WebResourceLink.vue';
import IconCompass from '@/shared/ui/icon/icons/IconCompass.vue';
import IconGear from '@/shared/ui/icon/icons/IconGear.vue';
import IconGlobe from '@/shared/ui/icon/icons/IconGlobe.vue';
import IconMenu from '@/shared/ui/icon/icons/IconMenu.vue';
import type { TourTaskState } from '@/features/guided-help/model/types.ts';
import GuideCatalogButton from '@/features/guided-help/ui/GuideCatalogButton.vue';
import BaseIconButton from '@/shared/ui/button/BaseIconButton.vue';
import BaseMenuBar from '@/shared/ui/menu/BaseMenuBar.vue';
import type { MenuAction, MenuBarMenu, MenuEntry } from '@/shared/ui/menu/menu-types.ts';
import type { ConnectionStatus } from '@/types.ts';

interface MenuPage {
  id: string;
  label: string;
  icon: Component;
}

const props = defineProps<{
  status: ConnectionStatus;
  locale: Locale;
  pages: readonly MenuPage[];
  sidebarExpanded: boolean;
  guideTaskState?: () => TourTaskState;
}>();

const emit = defineEmits<{
  connect: [];
  disconnect: [];
  reconnect: [];
  navigate: [itemId: string];
  'change-locale': [locale: Locale];
  'toggle-sidebar': [];
  commands: [];
}>();

const { t } = useI18n();
const hosted = useHostedWorkspace();
const accessory = inject(menuAccessoryKey, null);
const guideCatalog = useTemplateRef<InstanceType<typeof GuideCatalogButton>>('guideCatalog');
function openGuides(): void { guideCatalog.value?.open(); }
defineExpose({ openGuides });

const menus = computed<MenuBarMenu[]>(() => [
  {
    id: 'file',
    label: t('menu.file'),
    items: [
      { id: 'connect', label: t('connection.connect'), disabled: props.status === 'connected' || isConnectionBusy(props.status) },
      { id: 'reconnect', label: t('connection.reconnect'), disabled: props.status === 'idle' || isConnectionBusy(props.status) },
      { id: 'disconnect', label: t('connection.disconnect'), disabled: props.status !== 'connected' && !isConnectionBusy(props.status) },
      { type: 'separator', id: 'file-separator' },
      { id: 'navigate:settings', label: t('navigation.settings'), icon: markRaw(IconGear) },
    ],
  },
  {
    id: 'view',
    label: t('menu.view'),
    items: [
      ...props.pages.map((page) => ({ id: `navigate:${page.id}`, label: page.label, icon: markRaw(page.icon) })),
      { type: 'separator', id: 'view-separator' },
      { id: 'commands', label: t('settingsLayout.workspace.commands') + '  (Ctrl / ⌘ K)' },
      {
        id: 'language',
        label: t('menu.language'),
        icon: markRaw(IconGlobe),
        children: supportedLocales.map((locale) => ({
          id: `locale:${locale}`,
          label: localeLabel(locale),
          checked: locale === props.locale,
        })),
      },
    ],
  },
  {
    id: 'help',
    label: t('menu.help'),
    items: [{ id: 'help:guides', label: t('guides.catalog.button') }],
  },
]);

// The desktop shell renders these menus natively on Linux and Windows.
// The frontend stays the single owner of the menu model (connection state,
// plugin pages, locale) and ships it serialized; the host only renders and
// reports activations back. Icons are Vue components and cannot cross.
type WireMenuEntry = {
  type?: 'separator';
  id: string;
  label?: string;
  disabled?: boolean;
  checked?: boolean;
  children?: WireMenuEntry[];
};

function serializeMenuEntry(entry: MenuEntry): WireMenuEntry {
  if (entry.type === 'separator') return { type: 'separator', id: entry.id };
  const wire: WireMenuEntry = { id: entry.id, label: entry.label };
  if (entry.disabled) wire.disabled = true;
  if (entry.checked !== undefined) wire.checked = entry.checked;
  if (entry.children?.length) wire.children = entry.children.map(serializeMenuEntry);
  return wire;
}

const ipc = hosted ? undefined : ownerIpc();
if (ipc) {
  const root = document.documentElement;
  const theme = ref(currentAppTheme());
  const observer = new MutationObserver(() => { theme.value = currentAppTheme(); });
  observer.observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  onScopeDispose(() => observer.disconnect());

  watch([menus, theme], ([value, appTheme]) => {
    ipc.postMessage(JSON.stringify({
      type: 'shell-menu',
      theme: appTheme,
      menus: value.map((menu) => ({ id: menu.id, label: menu.label, items: menu.items.map(serializeMenuEntry) })),
    }));
  }, { immediate: true });
}

function onSelect(action: MenuAction): void {
  const separator = action.id.indexOf(':');
  const kind = separator < 0 ? action.id : action.id.slice(0, separator);
  const value = separator < 0 ? undefined : action.id.slice(separator + 1);
  if (kind === 'help' && value === 'guides') { openGuides(); return; }
  if (kind === 'commands') emit('commands');
  else if (kind === 'connect') emit('connect');
  else if (kind === 'reconnect') emit('reconnect');
  else if (kind === 'disconnect') emit('disconnect');
  else if (kind === 'navigate' && value) emit('navigate', value);
  else if (kind === 'locale' && value && supportedLocales.includes(value as Locale)) emit('change-locale', value as Locale);
}
</script>

<template>
  <header class="app-menu-bar">
    <BaseIconButton
      :label="t('navigation.toggleSidebar')"
      size="sm"
      :pressed="sidebarExpanded"
      :aria-expanded="sidebarExpanded"
      aria-controls="app-sidebar"
      @click="emit('toggle-sidebar')"
    >
      <IconMenu />
    </BaseIconButton>
    <BaseMenuBar
      :menus="menus"
      @select="onSelect"
    />
    <GuideCatalogButton
      ref="guideCatalog"
      hide-button
      :task-state="guideTaskState"
    />
    <nav v-if="hosted" class="app-menu-bar__title web-account-links" :aria-label="hosted.copy.value.title">
      <WebResourceLink
        resource="home"
        :url="hosted.home.value"
        :title="hosted.copy.value.home"
        :aria-label="hosted.copy.value.home"
      >
        <template #icon><IconCompass :size="15" /></template>
        {{ PRODUCT_NAME }}
      </WebResourceLink>
      <BaseIconButton size="sm" :label="hosted.copy.value.signOut" @click="hosted.signOut()">
        <IconLogOut />
      </BaseIconButton>
    </nav>
    <component :is="accessory" v-else-if="accessory" />
    <span v-else class="app-menu-bar__title">{{ PRODUCT_NAME }}</span>
  </header>
</template>
