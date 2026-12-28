<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import type { AnalyticsSessionRow } from '@shared/messages.ts';
import BaseDateText from '@/shared/ui/date-text/BaseDateText.vue';
import { AdaptiveDataTable } from '@remakelive/ui';
import { cachedNumberFormat, formatCount } from '@/shared/lib/intl.ts';
import type { TableSort } from '@/shared/ui/table/table-types.ts';

const props = defineProps<{
  sessions: readonly AnalyticsSessionRow[];
}>();

const { t, locale } = useI18n();
const sort = ref<TableSort | null>({ key: 'startedAt', direction: 'desc' });
const now = ref(Math.floor(Date.now() / 1000));
watch(() => props.sessions.some(row => row.endedAt === null), (live, _, cleanup) => {
  if (!live) return;
  const update = () => { now.value = Math.floor(Date.now() / 1000); };
  update();
  const timer = setInterval(update, 1000);
  cleanup(() => clearInterval(timer));
}, { immediate: true });

const metrics = ['peakViewers', 'chats', 'likes', 'gifts'] as const;
const sortKeys = ['startedAt', 'duration', ...metrics] as const;
const columns = computed(() => [
  { key: 'startedAt', label: t('analytics.sessions.started'), sortable: true },
  { key: 'duration', label: t('analytics.sessions.duration'), width: '14%', align: 'end' as const, sortable: true },
  ...metrics.map(key => ({
    key, label: t(`analytics.metrics.${key}`), width: '14%', align: 'end' as const, sortable: true,
  })),
]);

function formatDuration(secs: number): string {
  if (secs < 60) return cachedNumberFormat(locale.value, { style: 'unit', unit: 'second' }).format(secs);
  const hours = Math.floor(secs / 3_600);
  const minutes = Math.floor((secs % 3_600) / 60);
  if (hours > 0) return t('analytics.sessions.durationHm', { h: hours, m: minutes });
  return t('analytics.sessions.durationM', { m: minutes });
}

const rows = computed(() => {
  const rows = props.sessions.map((session, index) => ({
    ...session,
    rowId: `${session.startedAt}-${index}`,
    duration: Math.max(0, (session.endedAt ?? now.value) - session.startedAt),
    live: session.endedAt === null,
  }));
  const key = sortKeys.find(field => field === sort.value?.key);
  if (!key) return rows;
  const factor = sort.value?.direction === 'desc' ? -1 : 1;
  return rows.sort((a, b) => (a[key] - b[key]) * factor || b.startedAt - a.startedAt);
});
</script>

<template>
  <AdaptiveDataTable
    v-model:sort="sort"
    class="sessions-table"
    :aria-label="t('analytics.sessions.title')"
    :columns="columns"
    :rows="rows"
    :row-key="(row: { rowId: string }) => row.rowId"
  >
    <template #cell-startedAt="{ row }">
      <span class="sessions-table__start">
        <BaseDateText
          :value="Number(row.startedAt)"
          mode="datetime"
        />
        <span
          v-if="row.live"
          class="sessions-table__live"
        >{{ t('analytics.sessions.live') }}</span>
      </span>
    </template>
    <template #cell-duration="{ row }">
      {{ formatDuration(row.duration) }}
    </template>
    <template v-for="key in metrics" :key="key" #[`cell-${key}`]="{ value }">
      {{ formatCount(Number(value), locale) }}
    </template>
  </AdaptiveDataTable>
</template>
