<script setup lang="ts">
import { useAnalyticsMetrics } from '@/entities/analytics/model/metric-selection.ts';
import { MetricStrip, type MetricItem } from '@remakelive/ui/charts';
import { computed, type Component } from 'vue';
import { useI18n } from 'vue-i18n';
import type { AnalyticsDayRow, AnalyticsTotals } from '@shared/messages.ts';
import { formatCount } from '@/shared/lib/intl.ts';
import IconChat from '@/shared/ui/icon/icons/IconChat.vue';
import IconCoins from '@/shared/ui/icon/icons/IconCoins.vue';
import IconHeart from '@/shared/ui/icon/icons/IconHeart.vue';
import IconDiamond from '@/shared/ui/icon/icons/IconDiamond.vue';
import IconEye from '@/shared/ui/icon/icons/IconEye.vue';
import { analyticsDelta } from '../lib/analytics-delta.ts';
import { fillDaySeries, metricColor, type AnalyticsMetric } from '../lib/analytics-metrics.ts';
import { formatDayLabel } from '../lib/analytics-range.ts';

const analyticsMetrics = useAnalyticsMetrics();
const props = defineProps<{
  totals: AnalyticsTotals;
  previousTotals: AnalyticsTotals | null;
  days: readonly AnalyticsDayRow[];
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

const cards = computed(() => analyticsMetrics.map((metric): MetricItem & { icon: Component } => {
  const value = props.totals[metric] ?? 0;
  const previous = props.previousTotals ? (props.previousTotals[metric] ?? 0) : undefined;
  const delta = analyticsDelta(value, previous ?? null, t('analytics.kpi.new'));
  const values = fillDaySeries(props.days, props.startDay, props.endDay, metric);
  const peak = values.reduce((highest, sample) => Math.max(highest, sample), 0);
  const peakDay = props.startDay + values.indexOf(peak);
  return {
    label: t(`analytics.metrics.${metric}`),
    icon: icons[metric],
    color: metricColor[metric],
    value,
    previous,
    values,
    delta: { text: delta.text, direction: delta.tone === 'up' ? 1 : delta.tone === 'down' ? -1 : 0 },
    summary: {
      // Use the host aggregate. A period's peak viewers cannot be summed across days.
      average: formatValue(value / Math.max(1, values.length)),
      peak: peak > 0 ? `${formatDayLabel(peakDay, locale.value)} · ${formatValue(peak)}` : '—',
    },
  };
}));
</script>

<template>
  <MetricStrip
    compact
    :items="cards"
    :label="t('analytics.metricPicker')"
    :format-value="formatValue"
    :average-label="t('analytics.kpi.average')"
    :peak-label="t('analytics.insights.bestDay')"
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
