<script setup lang="ts">
import { includesSearchText } from '@/shared/lib/search-text.ts';
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { providerDisplayName, type ProviderManager } from '@/entities/connection/model/provider-manager.ts';
import BasePanel from '@/shared/ui/panel/BasePanel.vue';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import BaseTextField from '@/shared/ui/text-field/BaseTextField.vue';
import type { LiveChannel } from '@/types.ts';

const props = defineProps<{ provider: string; manager: ProviderManager; channel: string; disabled: boolean }>();
defineEmits<{ select: [handle: string] }>();
const { t, n } = useI18n();
const source = computed(() => props.provider === 'org.remakelive.twitch' ? 'TwitchTracker' : providerDisplayName(props.provider));
const rooms = ref<LiveChannel[]>([]);
const status = ref<'idle' | 'loading' | 'ready' | 'error'>('idle');
const search = ref('');
const visible = computed(() => {
  const query = search.value.trim().toLowerCase();
  return rooms.value.filter(room => includesSearchText(query, room.uniqueId, room.nickname, room.title));
});

async function refresh() {
  if (status.value === 'loading') return;
  status.value = 'loading';
  rooms.value = [];
  try {
    rooms.value = await props.manager.browse(props.provider);
    status.value = 'ready';
  } catch {
    status.value = 'error';
  }
}
</script>

<template>
  <BasePanel class="connections-page__explorer" :title="t('connections.explore.title')">
    <div class="grid min-w-0 gap-[var(--space-2)]">
      <p class="m-0">{{ t('providers.directorySource', { source }) }}</p>
      <BaseButton :disabled="status === 'loading'" @click="refresh">
        {{ status === 'idle' ? t('connections.explore.open') : t('connections.explore.refresh') }}
      </BaseButton>
      <p v-if="status === 'loading'" role="status">{{ t('connections.explore.loading') }}</p>
      <p v-else-if="status === 'error'" role="alert">
        {{ t('providers.discoveryUnavailable', { platform: providerDisplayName(provider) }) }}
      </p>
      <template v-else-if="status === 'ready'">
        <BaseTextField
          v-model="search"
          :aria-label="t('connections.explore.search')"
          :placeholder="t('connections.explore.search')"
          autocomplete="off"
        />
        <p v-if="!visible.length" role="status">{{ t('connections.explore.noMatches') }}</p>
        <div v-else class="grid max-h-[16rem] min-w-0 gap-[var(--space-1)] overflow-y-auto">
          <BaseButton
            v-for="room in visible"
            :key="room.uniqueId"
            :disabled="disabled"
            class="provider-directory__room"
            block
            :pressed="channel === room.uniqueId"
            :variant="channel === room.uniqueId ? 'default' : 'ghost'"
            @click="$emit('select', room.uniqueId)"
          >
            <span class="truncate" :title="room.title">
              <bdi>{{ room.nickname || room.uniqueId }}</bdi>
              <template v-if="room.title"> · <bdi>{{ room.title }}</bdi></template>
            </span>
            <span class="shrink-0">{{ n(room.viewers) }} {{ t('connections.explore.viewers') }}</span>
          </BaseButton>
        </div>
      </template>
    </div>
  </BasePanel>
</template>
