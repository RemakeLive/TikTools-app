<script setup lang="ts">
import { useAnalyticsMetrics } from '@/entities/analytics/model/metric-selection.ts';
import { DailyChart, SlotChart, type ChartSeries } from '@remakelive/ui/charts';
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { formatCount } from '@/shared/lib/intl.ts';
import { metricColor, type AnalyticsMetricSelection, type MetricSeries } from '../lib/analytics-metrics.ts';

const analyticsMetrics = useAnalyticsMetrics();
const props = defineProps<{
  series: MetricSeries;
  metric: AnalyticsMetricSelection;
  title: string;
  labels: readonly string[];
  /** Source indices in display order, e.g. Monday through Sunday. */
  order?: readonly number[];
  tickIndices: readonly number[];
}>();

const { t, locale } = useI18n();
const formatValue = (value: number) => formatCount(value, locale.value);
const tracks = computed<ChartSeries[]>(() => {
  const metrics = props.metric === 'all' ? analyticsMetrics : [props.metric];
  return metrics.map((metric) => ({
    label: t(`analytics.metrics.${metric}`),
    color: metricColor[metric],
    values: props.labels.map((_, i) => Math.max(0, props.series[metric][props.order?.[i] ?? i] ?? 0)),
  }));
});
</script>

<template>
  <!-- A single metric uses bars. Overlay multiple units as lines on a common scale. -->
  <component
    :is="metric === 'all' ? DailyChart : SlotChart"
    :label="`${title} · ${t(`analytics.metrics.${metric}`)}`"
    :labels="labels"
    :series="tracks"
    :format-value="formatValue"
    :tick-indices="tickIndices"
    :empty-label="t('analytics.empty.title')"
    hide-heading
  />
</template>
