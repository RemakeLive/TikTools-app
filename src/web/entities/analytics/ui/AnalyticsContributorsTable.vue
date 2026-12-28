<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { AnalyticsTopViewer } from '@shared/messages.ts';
import BaseDateText from '@/shared/ui/date-text/BaseDateText.vue';
import { AdaptiveDataTable } from '@remakelive/ui';
import type { TableSort } from '@/shared/ui/table/table-types.ts';
import { cachedNumberFormat, formatCount } from '@/shared/lib/intl.ts';
import ViewerAvatar from '@/entities/viewer/ui/ViewerAvatar.vue';
import { activeShare, totalsInteractions } from '../lib/analytics-insights.ts';
import { analyticsCopy } from '../lib/copy.ts';
import { useAnalyticsMetrics } from '../model/metric-selection.ts';
import {
  filterContributors,
  rankContributors,
  sortContributors,
  type ContributorSortKey,
  type RankedContributor,
} from '../lib/contributors.ts';

const props = defineProps<{
  viewers: readonly AnalyticsTopViewer[];
  query: string;
  limit?: number;
}>();

const sort = defineModel<TableSort | null>('sort', { default: null });
const { t, locale } = useI18n();
const metrics = useAnalyticsMetrics();
const countKeys = (['chats', 'likes', 'gifts', 'diamonds', 'shares'] as const)
  .filter(key => key !== 'diamonds' || metrics.includes('diamonds'));
const percent = computed(() => cachedNumberFormat(locale.value, { style: 'percent', maximumFractionDigits: 1 }));

const columns = computed(() => [
  { key: 'rank', label: t('analytics.contributors.rank'), width: '56px', compactWidth: '44px', sortable: true },
  { key: 'uniqueId', label: t('analytics.contributors.viewer'), sortable: true },
  {
    key: 'interactions',
    label: t('analytics.contributors.interactions'),
    width: '110px',
    compactWidth: '84px',
    align: 'end' as const,
    sortable: true,
  },
  { key: 'share', label: analyticsCopy(locale.value).share, width: '12%', align: 'end' as const, sortable: true },
  ...countKeys.map(key => ({
    key,
    label: key === 'shares' ? t('analytics.facts.shares') : t(`analytics.metrics.${key}`),
    width: '9%', align: 'end' as const, sortable: true,
  })),
  { key: 'lastSeen', label: t('analytics.contributors.lastActive'), width: '150px', compactWidth: '120px', align: 'end' as const, sortable: true },
]);

const rows = computed(() => {
  const filtered = filterContributors(rankContributors(props.viewers), props.query);
  const key = sort.value?.key === 'share' ? 'interactions' : sort.value?.key;
  const sorted = sort.value && key ? sortContributors(filtered, key as ContributorSortKey, sort.value.direction) : filtered;
  // The percentage remains a share of the whole ranking even while searching or previewing.
  const totalInteractions = totalsInteractions(props.viewers);
  return sorted.slice(0, props.limit).map((row) => ({
    ...row,
    share: activeShare(row.interactions, totalInteractions),
  }));
});

</script>

<template>
  <AdaptiveDataTable
    v-model:sort="sort"
    class="contributors-table"
    :aria-label="t('analytics.contributors.title')"
    :columns="columns"
    :rows="rows"
    :row-key="(row: RankedContributor) => row.uniqueId"
  >
    <template #cell-rank="{ value }">
      <span class="contributors-table__rank">#{{ value }}</span>
    </template>
    <template #cell-uniqueId="{ row }">
      <span class="contributors-table__viewer">
        <ViewerAvatar :handle="row.uniqueId" :src="row.avatarUrl" />
        <bdi :title="'@' + row.uniqueId">@{{ row.uniqueId }}</bdi>
      </span>
    </template>
    <template v-for="key in countKeys" :key="key" #[`cell-${key}`]="{ value }">
      {{ formatCount(Number(value), locale) }}
    </template>
    <template #cell-interactions="{ value }">
      <strong>{{ formatCount(Number(value), locale) }}</strong>
    </template>
    <template #cell-share="{ row }">
      <span class="contributors-table__share">
        <span
          class="contributors-table__share-bar"
          :style="{ width: `${row.share * 100}%` }"
        />
        {{ percent.format(row.share) }}
      </span>
    </template>
    <template #cell-lastSeen="{ value }">
      <BaseDateText
        v-if="Number(value) > 0"
        :value="Number(value)"
        mode="datetime"
      />
      <template v-else>—</template>
    </template>
    <template #empty>
      {{ query ? t('analytics.contributors.noMatches') : t('analytics.contributors.empty') }}
    </template>
  </AdaptiveDataTable>
</template>
