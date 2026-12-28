<script setup lang="ts">
import { computed, markRaw, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { WorkspaceLayout } from '@remakelive/ui';
import { builtinPages } from '@/app/model/use-shell-navigation.ts';
import { builtinTabPaths } from '@/app/router/tab-routes.ts';
import { useShellInteractions } from '@/app/model/use-shell-interactions.ts';
import AppNavigation from '@/widgets/app-navigation/ui/AppNavigation.vue';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import IconMenu from '@/shared/ui/icon/icons/IconMenu.vue';
import IconLayers from '@/shared/ui/icon/icons/IconLayers.vue';
import IconLogOut from '@/shared/ui/icon/icons/IconLogOut.vue';
import { webAppCopy } from './copy.ts';
import type { Locale } from '@/shared/i18n/supported-locales.ts';

const props = defineProps<{
  locale: Locale;
  channel: string;
  installed: boolean;
  busy: boolean;
  status: string;
}>();
defineEmits<{ logout: []; disconnect: [] }>();
const { t } = useI18n();
const copy = computed(() => webAppCopy[props.locale]);
const route = useRoute();
const router = useRouter();
const collapsed = ref(false);
const { sidebarRail, sidebarExpanded, drawerOpen, toggleSidebar, closeDrawer } =
  useShellInteractions(collapsed, () => { collapsed.value = !collapsed.value; });
watch(() => route.name, closeDrawer);
const sections = computed(() => [
  {
    id: 'workspace', label: t('navigation.sections.workspace'),
    items: builtinPages.map(({ tab, label, icon }) => ({
      id: tab, label: t(label), icon: markRaw(icon), to: builtinTabPaths[tab],
    })),
  },
  ...(props.installed ? [{
    id: 'plugins', label: t('navigation.sections.plugins'),
    items: [{ id: 'stage', label: copy.value.stageAlerts, icon: markRaw(IconLayers), to: '/stage' }],
  }] : []),
]);
</script>

<template>
  <WorkspaceLayout
    class="app-layout web-workspace" :drawer-open="drawerOpen"
    :close-label="t('navigation.toggleSidebar')" @close="closeDrawer"
  >
    <template #header>
      <header class="web-bar">
        <BaseButton
          variant="ghost" :aria-label="t('navigation.toggleSidebar')" :aria-expanded="sidebarExpanded"
          aria-controls="app-sidebar" data-web-menu @click="toggleSidebar"
        ><IconMenu /></BaseButton>
        <strong class="web-brand"><img src="../icon.svg" alt="" width="24" height="24" />TikTools</strong>
        <div class="web-channel">
          <template v-if="channel">
            <button type="button" @click="router.push('/connections')">@{{ channel }}</button>
            <BaseButton @click="$emit('disconnect')">{{ copy.liveDisconnect }}</BaseButton>
          </template>
        </div>
        <BaseButton variant="ghost" :aria-label="copy.signOut" :title="copy.signOut" :disabled="busy" @click="$emit('logout')">
          <template #icon><IconLogOut /></template>
          <span class="web-bar__label">{{ copy.signOut }}</span>
        </BaseButton>
      </header>
      <p class="web-status" role="status" :aria-label="copy.title">{{ status }}</p>
    </template>
    <template #navigation>
      <AppNavigation
        id="app-sidebar" class="app-layout__navigation"
        :class="{ 'app-layout__navigation--collapsed': sidebarRail, 'app-layout__navigation--open': drawerOpen }"
        :sections="sections" :collapsed="sidebarRail"
      />
    </template>
    <slot />
  </WorkspaceLayout>
</template>
