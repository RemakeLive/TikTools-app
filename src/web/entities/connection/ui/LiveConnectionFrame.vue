<script setup lang="ts">
import { inject } from 'vue';
import { providerGuideKey } from '../lib/provider-guide.ts';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import IconPlus from '@/shared/ui/icon/icons/IconPlus.vue';
import { useI18n } from 'vue-i18n';
import type { ConnectionStatus } from '@/types.ts';
import BasePanel from '@/shared/ui/panel/BasePanel.vue';
import ConnectionIndicator from './ConnectionIndicator.vue';

defineProps<{
  platform?: { name: string; manage?: () => void };
  status?: ConnectionStatus;
  label?: string;
  reconnectAttempt?: number | null;
  reconnectDelayMs?: number | null;
  maxReconnectAttempts?: number;
}>();

const { t } = useI18n();
const guide = inject(providerGuideKey, null);
</script>

<template>
  <BasePanel :title="platform?.name ?? t('providers.connection')" header-layout="inline">
    <template v-if="status || $slots.tools || $slots.status" #actions>
      <slot name="tools" />
      <slot name="status">
        <ConnectionIndicator
          v-if="status"
          :status="status"
          :label="label"
          :reconnect-attempt="reconnectAttempt"
          :reconnect-delay-ms="reconnectDelayMs"
          :max-reconnect-attempts="maxReconnectAttempts"
        />
      </slot>
    </template>
    <slot />
    <template v-if="$slots.footer || (platform && (platform.manage || guide))" #footer>
      <div v-if="platform && (platform.manage || guide)" class="connections-page__platforms" data-guide="connection-platforms">
        <BaseButton
          v-if="platform.manage"
          class="connections-platforms__manage"
          size="sm"
          variant="ghost"
          aria-haspopup="dialog"
          @click="platform.manage()"
        >
          <template #icon><IconPlus /></template>
          {{ t('providers.add') }}
        </BaseButton>
        <component v-else-if="guide" :is="guide" />
      </div>
      <div class="flex min-w-0 flex-1 flex-wrap justify-end gap-[var(--space-2)]">
        <slot name="footer" />
      </div>
    </template>
  </BasePanel>
</template>
