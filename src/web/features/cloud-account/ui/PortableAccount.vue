<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { isLocale } from '@/shared/i18n/supported-locales.ts';
import BaseIconButton from '@/shared/ui/button/BaseIconButton.vue';
import { SettingsSection } from '@remakelive/ui';
import IconCloud from '@/shared/ui/icon/icons/IconCloud.vue';
import IconFile from '@/shared/ui/icon/icons/IconFile.vue';
import IconRefresh from '@/shared/ui/icon/icons/IconRefresh.vue';
import { accessCopy } from '../model/access-copy.ts';
import CloudAccountSummary from './CloudAccountSummary.vue';

defineProps<{
  email: string;
  documents: { id: string; revision: number }[];
  desktop?: boolean;
  loading?: boolean;
  failed?: boolean;
  busy?: boolean;
}>();
const emit = defineEmits<{ signOut: []; refresh: [] }>();
const { locale, t } = useI18n();
const copy = computed(() => accessCopy[isLocale(locale.value) ? locale.value : 'en']);
</script>

<template>
  <div class="cloud-workspace portable-account" data-guide-scope="account">
    <div class="cloud-workspace__grid">
      <aside class="cloud-workspace__aside" data-guide="account-summary">
        <!-- The web menu already exposes sign-out on every screen. -->
        <CloudAccountSummary :email="email" :busy="busy" :hide-sign-out="!desktop" @sign-out="emit('signOut')" />
        <p v-if="desktop" class="cloud-account__muted">{{ t('account.storedInMemory') }}</p>
      </aside>
      <SettingsSection data-guide="account-documents" :title="t('cloudLibrary.mine')" :description="copy.documentsHint" :aria-busy="loading">
        <template #icon><IconCloud /></template>
        <template v-if="desktop" #actions>
          <BaseIconButton :label="copy.refreshDocuments" :disabled="busy" @click="emit('refresh')">
            <IconRefresh />
          </BaseIconButton>
        </template>
        <p v-if="loading" role="status" class="cloud-account__muted">{{ t('cloudLibrary.loading') }}</p>
        <p v-else-if="failed" role="status" class="cloud-account__muted">{{ t('cloudLibrary.unavailable') }}</p>
        <p v-else-if="!documents.length" class="cloud-account__muted">{{ t('cloudLibrary.empty') }}</p>
        <ul v-else class="portable-account__records">
          <li v-for="record in documents" :key="record.id">
            <IconFile aria-hidden="true" :size="16" />
            <span>{{ record.id }} · r{{ record.revision }}</span>
          </li>
        </ul>
      </SettingsSection>
    </div>
  </div>
</template>
