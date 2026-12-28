<script setup lang="ts">
import { AdaptiveDataTable, Badge } from '@remakelive/ui';
import { computed, useSlots } from 'vue';
import { useI18n } from 'vue-i18n';
import type { ViewerRecord } from '@shared/messages.ts';
import { formatCount } from '@/shared/lib/intl.ts';
import type { TableSort } from '@/shared/ui/table/table-types.ts';
import { filterViewers, rankViewers, sortViewers, type LeaderboardSortKey, type RankedViewer } from '../lib/leaderboard.ts';

const props = defineProps<{
  viewers: readonly ViewerRecord[];
  query: string;
  currency: string;
}>();

const sort = defineModel<TableSort | null>('sort', { default: null });
const selected = defineModel<string | null>('selected', { default: null });
const { t, locale } = useI18n();
const slots = useSlots();

const columns = computed(() => [
  { key: 'rank', label: t('points.leaderboard.rank'), width: '64px', compactWidth: '44px', sortable: true },
  { key: 'uniqueId', label: t('points.leaderboard.viewer'), sortable: true },
  { key: 'level', label: t('points.leaderboard.level'), width: '80px', compactWidth: '64px', align: 'end' as const, sortable: true },
  { key: 'points', label: props.currency, width: '120px', compactWidth: '96px', align: 'end' as const, sortable: true },
  ...(slots.actions ? [{ key: 'actions', label: '', width: '44px', align: 'center' as const }] : []),
]);

const rows = computed(() => {
  const filtered = filterViewers(rankViewers(props.viewers), props.query);
  return sort.value ? sortViewers(filtered, sort.value.key as LeaderboardSortKey, sort.value.direction) : filtered;
});

defineExpose({ count: computed(() => rows.value.length) });
</script>

<template>
  <AdaptiveDataTable
    v-model:sort="sort"
    v-model:selected="selected"
    class="leaderboard-table"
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
        <span>@{{ row.uniqueId }}</span>
        <span
          v-if="row.nickname"
          class="leaderboard-table__nickname"
        >{{ row.nickname }}</span>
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
      <span class="leaderboard-table__points">{{ formatCount(row.points, locale) }}</span>
    </template>
    <template #cell-actions="{ row }">
      <slot
        name="actions"
        :viewer="row"
      />
    </template>
    <template #empty>
      {{ query ? t('points.leaderboard.noMatches') : t('points.leaderboard.empty') }}
    </template>
  </AdaptiveDataTable>
</template>
