<script setup lang="ts">
import { WorkspaceNavigation } from '@remakelive/ui';
import { RouterLink } from 'vue-router';
import { useI18n } from 'vue-i18n';
import type { NavigationSection } from '../model/navigation-types.ts';

withDefaults(
  defineProps<{
    sections: readonly NavigationSection[];
    collapsed?: boolean;
  }>(),
  { collapsed: false },
);

const { t } = useI18n();
</script>

<template>
  <WorkspaceNavigation
    :sections="sections"
    :collapsed="collapsed"
    :link-component="RouterLink"
    :label="t('navigation.label')"
  />
</template>
