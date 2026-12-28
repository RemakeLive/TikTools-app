<script setup lang="ts">
import { AdaptiveDataTable, Badge } from '@remakelive/ui';
import { computed, useSlots, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import type { ViewerRecord } from '@shared/messages.ts';
import { MetricStrip } from '@remakelive/ui/charts';
import { cachedNumberFormat } from '@/shared/lib/intl.ts';
import ViewerAvatar from '@/entities/viewer/ui/ViewerAvatar.vue';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import BaseEmptyState from '@/shared/ui/empty-state/BaseEmptyState.vue';
import IconTrophy from '@/shared/ui/icon/icons/IconTrophy.vue';
import type { TableSort } from '@/shared/ui/table/table-types.ts';
import { filterViewers, rankViewers, sortViewers, type LeaderboardSortKey, type RankedViewer } from '../lib/leaderboard.ts';

const props = defineProps<{
  viewers: readonly ViewerRecord[];
  query: string;
  currency: string;
}>();

const emit = defineEmits<{ clear: [] }>();
const sort = defineModel<TableSort | null>('sort', { default: null });
const selected = defineModel<string | null>('selected', { default: null });
const { t, locale } = useI18n();
const slots = useSlots();

const columns = computed(() => [
  { key: 'rank', label: t('points.leaderboard.rank'), width: '64px', compactWidth: '60px', sortable: true },
  { key: 'uniqueId', label: t('points.leaderboard.viewer'), sortable: true },
  { key: 'level', label: t('points.leaderboard.level'), width: '80px', compactWidth: '64px', align: 'end' as const, sortable: true },
  { key: 'points', label: props.currency, width: '120px', compactWidth: '84px', align: 'end' as const, sortable: true },
  ...(slots.actions ? [{ key: 'actions', label: '', width: '44px', align: 'center' as const }] : []),
]);

const ranked = computed(() => rankViewers(props.viewers));
const filtered = computed(() => filterViewers(ranked.value, props.query));
const rows = computed(() => sort.value
  ? sortViewers(filtered.value, sort.value.key as LeaderboardSortKey, sort.value.direction)
  : filtered.value);

watch(filtered, (viewers) => {
  if (selected.value && !viewers.some(viewer => viewer.uniqueId === selected.value)) selected.value = null;
});

function guardRowMenu(event: MouseEvent): void {
  const row = event.target instanceof Element ? event.target.closest('tr[data-row-id]') : null;
  if (!row || row.getAttribute('data-row-id') !== selected.value) event.stopPropagation();
}

const formatter = computed(() => cachedNumberFormat(locale.value, { maximumFractionDigits: 2 }));
const summary = computed(() => {
  let total = 0;
  let best = -Infinity;
  for (const { points } of filtered.value) {
    total += points;
    best = Math.max(best, points);
  }
  return { total, best: filtered.value.length ? best : 0 };
});

const metrics = computed(() => [
  { label: t('points.leaderboard.total'), value: summary.value.total },
  { label: t('points.leaderboard.average'), value: summary.value.total / (filtered.value.length || 1) },
  { label: t('points.leaderboard.best'), value: summary.value.best },
]);

defineExpose({ count: computed(() => rows.value.length) });
</script>

<template>
  <div class="leaderboard-table" @contextmenu="guardRowMenu">
    <MetricStrip
      v-if="rows.length"
      class="leaderboard-table__metrics"
      :label="currency"
      :items="metrics"
      :format-value="formatter.format"
    />
    <AdaptiveDataTable
      v-model:sort="sort"
      v-model:selected="selected"
      class="leaderboard-table__grid"
      :aria-label="t('points.leaderboard.title')"
      :columns="columns"
      :rows="rows"
      :row-key="(row: RankedViewer) => row.uniqueId"
      selectable
      :pin-last-column="!!slots.actions"
    >
      <template #cell-rank="{ row }">
        <span
          class="leaderboard-table__rank"
          :class="{ 'leaderboard-table__rank--podium': row.rank <= 3 }"
        >#{{ row.rank }}</span>
      </template>
      <template #cell-uniqueId="{ row }">
        <span class="leaderboard-table__viewer">
          <ViewerAvatar :handle="row.uniqueId" :size="28" />
          <span class="leaderboard-table__identity">
            <span :title="'@' + row.uniqueId">@{{ row.uniqueId }}</span>
            <span
              v-if="row.nickname && row.nickname !== row.uniqueId"
              class="leaderboard-table__nickname"
              :title="row.nickname"
            >{{ row.nickname }}</span>
            <span class="leaderboard-table__level">{{ t('points.leaderboard.level') }} {{ row.level }}</span>
          </span>
          <Badge
            v-if="row.isSubscriber"
            class="leaderboard-table__badge"
          >{{ t('points.leaderboard.subscriber') }}</Badge>
        </span>
      </template>
      <template #cell-level="{ row }">
        {{ row.level }}
      </template>
      <template #cell-points="{ row }">
        <span class="leaderboard-table__points">{{ formatter.format(row.points) }}</span>
        <span v-if="summary.best > 0" class="leaderboard-table__track" aria-hidden="true">
          <span :style="{ width: Math.max(0, row.points / summary.best * 100) + '%' }" />
        </span>
      </template>
      <template #cell-actions="{ row }">
        <slot
          name="actions"
          :viewer="row"
        />
      </template>
      <template #empty>
        <BaseEmptyState :title="query ? t('points.leaderboard.noMatches') : t('points.leaderboard.empty')">
          <template #icon><IconTrophy /></template>
          <BaseButton v-if="query" size="sm" @click="emit('clear')">
            {{ t('points.leaderboard.clearSearch') }}
          </BaseButton>
        </BaseEmptyState>
      </template>
    </AdaptiveDataTable>
  </div>
</template>
