<script setup lang="ts">
import { useAnalyticsMetrics } from '@/entities/analytics/model/metric-selection.ts';
import { DailyChart, type ChartSeries } from '@remakelive/ui/charts';
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { AnalyticsDayRow } from '@shared/messages.ts';
import { formatCount } from '@/shared/lib/intl.ts';
import { fillDaySeries, metricColor, type AnalyticsMetricSelection } from '../lib/analytics-metrics.ts';
import { formatDayDate, formatDayLabel, type AnalyticsDaySpan } from '../lib/analytics-range.ts';

const analyticsMetrics = useAnalyticsMetrics();
const props = defineProps<{
  days: readonly AnalyticsDayRow[];
  span: AnalyticsDaySpan;
  metric: AnalyticsMetricSelection;
  previousDays?: readonly AnalyticsDayRow[];
}>();

const { t, locale } = useI18n();
const labels = computed(() => Array.from(
  { length: props.span.endDay - props.span.startDay + 1 },
  (_, i) => formatDayDate(props.span.startDay + i, locale.value),
));
const tickLabel = (index: number) => formatDayLabel(props.span.startDay + index, locale.value);
const formatValue = (value: number) => formatCount(value, locale.value);

const series = computed<ChartSeries[]>(() => {
  const { startDay, endDay } = props.span;
  const metrics = props.metric === 'all' ? analyticsMetrics : [props.metric];
  // The reference period immediately precedes the current range. Suppress it
  // in the overlay so that five metrics don't become ten competing lines.
  const reference = props.metric === 'all' ? undefined : props.previousDays;
  return metrics.map((metric) => ({
    label: t(`analytics.metrics.${metric}`),
    color: metricColor[metric],
    values: fillDaySeries(props.days, startDay, endDay, metric),
    previous: reference ? fillDaySeries(reference, startDay - (endDay - startDay + 1), startDay - 1, metric) : undefined,
  }));
});
</script>

<template>
  <DailyChart
    :label="`${t('analytics.activity.title')} · ${t(`analytics.metrics.${metric}`)}`"
    :labels="labels"
    :series="series"
    :format-value="formatValue"
    :tick-label="tickLabel"
    :compare-label="t('analytics.comparePrevious')"
    :empty-label="t('analytics.empty.title')"
    hide-heading
  />
</template>
