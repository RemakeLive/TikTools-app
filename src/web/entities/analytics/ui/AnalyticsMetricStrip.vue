<script setup lang="ts">
import { useAnalyticsMetrics } from '@/entities/analytics/model/metric-selection.ts';
import { MetricStrip, type MetricItem } from '@remakelive/ui/charts';
import { computed, type Component } from 'vue';
import { useI18n } from 'vue-i18n';
import type { AnalyticsDayRow, AnalyticsHourRow, AnalyticsTotals } from '@shared/messages.ts';
import { cachedNumberFormat, formatCount } from '@/shared/lib/intl.ts';
import IconChat from '@/shared/ui/icon/icons/IconChat.vue';
import IconCoins from '@/shared/ui/icon/icons/IconCoins.vue';
import IconHeart from '@/shared/ui/icon/icons/IconHeart.vue';
import IconDiamond from '@/shared/ui/icon/icons/IconDiamond.vue';
import IconEye from '@/shared/ui/icon/icons/IconEye.vue';
import { analyticsDelta } from '../lib/analytics-delta.ts';
import { fillDaySeries, formatHourLabel, hourRowsToSeries, metricColor, type AnalyticsMetric } from '../lib/analytics-metrics.ts';
import { formatDayLabel } from '../lib/analytics-range.ts';

const analyticsMetrics = useAnalyticsMetrics();
const props = defineProps<{
  totals: AnalyticsTotals;
  previousTotals: AnalyticsTotals | null;
  days: readonly AnalyticsDayRow[];
  hours?: readonly AnalyticsHourRow[];
  startDay: number;
  endDay: number;
}>();

const { t, locale } = useI18n();
const formatValue = (value: number) => formatCount(value, locale.value);
const icons: Record<AnalyticsMetric, Component> = {
  chats: IconChat,
  gifts: IconCoins,
  likes: IconHeart,
  diamonds: IconDiamond,
  peakViewers: IconEye,
};

const hourly = computed(() => props.startDay === props.endDay && props.hours?.length ? hourRowsToSeries(props.hours) : null);
const cards = computed(() => analyticsMetrics.map((metric): MetricItem & { icon: Component } => {
  const value = props.totals[metric] ?? 0;
  const previous = props.previousTotals ? (props.previousTotals[metric] ?? 0) : undefined;
  const delta = analyticsDelta(value, previous ?? null, t('analytics.kpi.new'));
  const days = fillDaySeries(props.days, props.startDay, props.endDay, metric);
  const values = hourly.value?.[metric] ?? days;
  const peak = values.reduce((highest, sample) => Math.max(highest, sample), 0);
  const index = values.indexOf(peak);
  const peakLabel = hourly.value ? formatHourLabel(index) : formatDayLabel(props.startDay + index, locale.value);
  // The aggregate is the period maximum. Average the daily peaks instead.
  const dailyTotal = metric === 'peakViewers' ? days.reduce((sum, count) => sum + count, 0) : value;
  return {
    label: t(`analytics.metrics.${metric}`),
    icon: icons[metric],
    color: metricColor[metric],
    value,
    previous,
    values,
    delta: { text: delta.text, direction: delta.tone === 'up' ? 1 : delta.tone === 'down' ? -1 : 0 },
    summary: {
      average: cachedNumberFormat(locale.value, { maximumFractionDigits: 1 }).format(dailyTotal / Math.max(1, days.length)),
      peak: peak > 0 ? `${peakLabel} · ${formatValue(peak)}` : '—',
    },
  };
}));
</script>

<template>
  <MetricStrip
    :locale="locale"
    :items="cards"
    :label="t('analytics.metricPicker')"
    :format-value="formatValue"
    :average-label="t('analytics.kpi.average')"
    :peak-label="t(hourly ? 'analytics.insights.peakHour' : 'analytics.insights.bestDay')"
    :compare-label="t('analytics.kpi.vsPrevious')"
  >
    <template #icon="{ index }">
      <component
        :is="cards[index]?.icon"
        :style="{ color: cards[index]?.color }"
        :size="14"
      />
    </template>
  </MetricStrip>
</template>
