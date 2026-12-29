<script setup lang="ts">
import DiagnosticStatusAction from "@/shared/diagnostics/DiagnosticStatusAction.vue";
import { AdaptiveDataTable } from '@remakelive/ui';
import { computed, onActivated, onBeforeUnmount, onDeactivated, onMounted, reactive, ref, toRefs } from 'vue';
import { useI18n } from 'vue-i18n';
import { useDiscoveryStore } from '@/entities/live-room/model/discovery-store.ts';
import { createDiscoveryState } from '@/entities/live-room/model/discovery-state.ts';
import ViewerAvatar from '@/entities/viewer/ui/ViewerAvatar.vue';
import { useHostedWorkspace } from '@/shared/model/hosted-workspace.ts';
import { formatCount } from '@/shared/lib/intl.ts';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import BaseIconButton from '@/shared/ui/button/BaseIconButton.vue';
import IconDice from '@/shared/ui/icon/icons/IconDice.vue';
import IconRefresh from '@/shared/ui/icon/icons/IconRefresh.vue';
import IconSearch from '@/shared/ui/icon/icons/IconSearch.vue';
import BasePanel from '@/shared/ui/panel/BasePanel.vue';
import BaseEmptyState from '@/shared/ui/empty-state/BaseEmptyState.vue';
import type { TableSort } from '@/shared/ui/table/table-types.ts';
import BaseTextField from '@/shared/ui/text-field/BaseTextField.vue';
import type { LiveChannel } from '@/types.ts';

const props = defineProps<{
  currentCreator: string;
}>();

const emit = defineEmits<{ connect: [room: LiveChannel] }>();

const { t, locale } = useI18n();
const hosted = useHostedWorkspace();
// A web account owns its own results, pending requests and debounce timers.
const store = hosted ? reactive(createDiscoveryState(hosted.discover)) : useDiscoveryStore();
if (hosted) {
  // The hosted directory starts open. A cached page keeps its results, including
  // empty and rate-limited responses. Only restart a search interrupted by navigation.
  onMounted(() => store.setOpen(true));
  onDeactivated(() => store.setOpen(false));
  onActivated(() => {
    if (!store.open && store.status === 'loading') store.setOpen(true);
  });
}
onBeforeUnmount(() => hosted ? store.dispose() : store.setOpen(false));
const { keyword, rooms, status, error, notice, nextOffset, randomCandidate } = toRefs(store);
const open = computed(() => Boolean(hosted) || store.open);
const locked = computed(() => hosted?.busy.value || hosted?.connected.value);

function connect(room: LiveChannel): void {
  if (store.isStale()) {
    store.markStale();
    store.refresh();
    return;
  }
  emit('connect', room);
}

const sort = ref<TableSort | null>(null);
const sorted = computed(() => {
  const order = sort.value;
  if (!order) return rooms.value;
  const factor = order.direction === 'asc' ? 1 : -1;
  return [...rooms.value].sort((a, b) => factor * (order.key === 'viewers'
    ? a.viewers - b.viewers
    : a.uniqueId.localeCompare(b.uniqueId, locale.value)));
});
const columns = computed(() => [
  { key: 'uniqueId', label: t('connections.explore.creator'), width: '34%', compactWidth: 'auto', sortable: true },
  { key: 'title', label: t('connections.explore.roomTitle') },
  { key: 'viewers', label: t('connections.explore.viewers'), width: '130px', compactWidth: '86px', align: 'end' as const, sortable: true },
  { key: 'connect', label: '', width: '128px', compactWidth: '100px', align: 'end' as const },
]);

const statusMessage = computed(() => {
  if (notice.value === 'stale') return t('connections.explore.stale');
  if (notice.value === 'noMatches') return t('connections.explore.noMatches');
  switch (status.value) {
    case 'loading':
      return t('connections.explore.loading');
    case 'error':
      return hosted ? t('diagnostics.discoveryFailed') : t('connections.explore.error', { message: error.value });
    case 'auth_required':
      return t('connections.explore.authRequired');
    case 'rate_limited':
      return hosted?.platform.value === 'kick' ? hosted.copy.value.tooMany : t('connections.explore.rateLimited');
    case 'ready':
      return rooms.value.length ? '' : t('connections.explore.noMatches');
    default:
      return '';
  }
});
const retryable = computed(() => status.value === 'error' || status.value === 'rate_limited');
</script>

<template>
  <BasePanel
    class="live-explorer"
    :class="{ 'live-explorer--hosted': hosted }"
    :title="t('connections.explore.title')"
    :header-layout="hosted ? 'auto' : 'inline'"
    flush
  >
    <template v-if="hosted && rooms.length" #status>{{ formatCount(rooms.length, locale) }}</template>
    <template #actions>
      <div v-if="open" class="live-explorer__tools">
        <BaseTextField
          :model-value="keyword"
          class="live-explorer__search"
          type="search"
          :size="hosted ? 'md' : 'sm'"
          :placeholder="t('connections.explore.search')"
          :aria-label="t('connections.explore.search')"
          :maxlength="hosted ? 64 : undefined"
          autocomplete="off"
          @keydown.enter.prevent="store.refresh()"
          @update:model-value="store.setKeyword"
        >
          <template #prefix>
            <IconSearch />
          </template>
        </BaseTextField>
        <BaseIconButton
          :label="t('connections.explore.refresh')"
          :size="hosted ? 'md' : 'sm'"
          :disabled="status === 'loading'"
          @click="store.refresh()"
        >
          <IconRefresh />
        </BaseIconButton>
        <BaseIconButton
          :label="t('connections.explore.random')"
          :size="hosted ? 'md' : 'sm'"
          :disabled="status === 'loading' || !rooms.length"
          @click="store.pickRandom(props.currentCreator)"
        >
          <IconDice />
        </BaseIconButton>
      </div>
      <BaseButton
        v-if="open && !hosted"
        size="sm"
        variant="ghost"
        @click="store.setOpen(false)"
      >
        {{ t('connections.explore.hide') }}
      </BaseButton>
    </template>

    <div
      v-if="!open"
      class="live-explorer__closed"
    >
      <BaseButton
        :title="t('connections.explore.closedHint')"
        @click="store.setOpen(true)"
      >
        <template #icon>
          <IconSearch />
        </template>
        {{ t('connections.explore.open') }}
      </BaseButton>
    </div>
    <template v-else>
      <div
        v-if="randomCandidate"
        class="live-explorer__random"
        role="status"
      >
        <span class="live-explorer__random-label">{{ t('connections.explore.randomPreview') }}</span>
        <strong>@{{ randomCandidate.uniqueId }}</strong>
        <span class="live-explorer__spacer" />
        <BaseButton
          size="sm"
          variant="primary"
          :disabled="locked"
          @click="connect(randomCandidate)"
        >
          {{ t('connection.connect') }}
        </BaseButton>
        <BaseButton
          size="sm"
          variant="ghost"
          @click="store.clearRandom()"
        >
          {{ t('connections.explore.dismiss') }}
        </BaseButton>
      </div>
      <DiagnosticStatusAction
        v-if="!hosted && status === 'error'"
        :label="t('diagnostics.discoveryFailed')"
        source="discovery"
      />
      <BaseEmptyState
        v-else-if="hosted && !rooms.length && statusMessage"
        role="status"
        :title="statusMessage"
      >
        <template #icon><IconSearch /></template>
        <BaseButton v-if="retryable" @click="store.refresh()">
          {{ t('connections.explore.retry') }}
        </BaseButton>
        <BaseButton v-else-if="status === 'ready' && keyword" @click="store.setKeyword('')">
          {{ t('connections.explore.open') }}
        </BaseButton>
      </BaseEmptyState>
      <p
        v-else-if="statusMessage"
        class="live-explorer__status"
        role="status"
      >
        {{ statusMessage }}
        <BaseButton
          v-if="retryable"
          size="sm"
          @click="store.refresh()"
        >
          {{ t('connections.explore.retry') }}
        </BaseButton>
      </p>
      <AdaptiveDataTable
        v-if="rooms.length"
        v-model:sort="sort"
        class="live-explorer__table"
        :aria-label="t('connections.explore.title')"
        :compact-at="560"
        :columns="columns"
        :rows="sorted"
        :row-key="(room: LiveChannel) => room.roomId || room.uniqueId"
      >
        <template #cell-uniqueId="{ row }">
          <span class="live-explorer__creator">
            <ViewerAvatar :handle="row.uniqueId" :size="28" />
            <span class="live-explorer__identity">
              <bdi v-if="row.nickname && row.nickname !== row.uniqueId" :title="row.nickname">{{ row.nickname }}</bdi>
              <bdi :title="'@' + row.uniqueId">@{{ row.uniqueId }}</bdi>
            </span>
          </span>
        </template>
        <template #cell-title="{ row }">
          <span
            class="live-explorer__title"
            :title="row.title"
          >{{ row.title || '—' }}</span>
        </template>
        <template #cell-viewers="{ row }">
          {{ row.viewers > 0 ? formatCount(row.viewers, locale) : '—' }}
        </template>
        <template #cell-connect="{ row }">
          <BaseButton
            size="sm"
            :disabled="locked"
            :aria-label="t('connection.connect') + ' @' + row.uniqueId"
            @click="connect(row)"
          >
            {{ t('connection.connect') }}
          </BaseButton>
        </template>
      </AdaptiveDataTable>
    </template>

    <template
      v-if="open && nextOffset !== null"
      #footer
    >
      <BaseButton
        size="sm"
        block
        :disabled="status === 'loading'"
        @click="store.loadMore()"
      >
        {{ t('connections.explore.loadMore') }}
      </BaseButton>
    </template>
  </BasePanel>
</template>
