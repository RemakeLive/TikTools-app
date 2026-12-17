<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import BasePanel from '@/shared/ui/panel/BasePanel.vue';

defineProps<{ platform: string }>();
const { t } = useI18n();
</script>

<template>
  <BasePanel class="connections-page__explorer" :title="t('connections.explore.title')">
    <div class="grid gap-[var(--space-3)]">
      <h3 class="m-0">{{ t('providers.discoveryGuide') }}</h3>
      <p class="m-0">{{ platform ? t('providers.discoveryUnavailable', { platform }) : t('providers.discoveryChoosePlatform') }}</p>
      <ol v-if="platform" class="m-0 list-decimal [padding-inline-start:var(--space-6)]">
        <li>{{ t('providers.discoveryFindChannel', { platform }) }}</li>
        <li>{{ t('providers.discoveryCopyChannel') }}</li>
        <li>{{ t('providers.discoveryConnect') }}</li>
      </ol>
    </div>
  </BasePanel>
</template>
