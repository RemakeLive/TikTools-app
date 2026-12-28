<script setup lang="ts">
import { useAnalyticsMetrics } from '@/entities/analytics/model/metric-selection.ts';
import BaseEmptyState from '@/shared/ui/empty-state/BaseEmptyState.vue';
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import {
  formatHourLabel,
  HOURS_PER_DAY,
  type AnalyticsMetricSelection,
  type MetricSeries,
} from '../lib/analytics-metrics.ts';
import AnalyticsSlotChart from './AnalyticsSlotChart.vue';

const analyticsMetrics = useAnalyticsMetrics();
const props = defineProps<{
  series: MetricSeries;
  metric: AnalyticsMetricSelection;
}>();

const labels = Array.from({ length: HOURS_PER_DAY }, (_, hour) => formatHourLabel(hour));
const ticks = [0, 6, 12, 18, HOURS_PER_DAY - 1];
const { t } = useI18n();
const hasActivity = computed(() => {
  const metrics = props.metric === 'all' ? analyticsMetrics : [props.metric];
  return metrics.some((metric) => props.series[metric].some((value) => value > 0));
});
</script>

<template>
  <div>
    <AnalyticsSlotChart
      :title="t('analytics.activity.pattern')"
      :series="series"
      :metric="metric"
      :labels="labels"
      :tick-indices="ticks"
    />
    <BaseEmptyState
      v-if="!hasActivity"
      class="hourly-chart__empty"
      inline
      role="none"
      :title="t('analytics.noHourlyData')"
    />
  </div>
</template>
