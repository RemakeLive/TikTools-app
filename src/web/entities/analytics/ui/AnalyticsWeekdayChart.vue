<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import {
  WEEKDAYS_PER_WEEK,
  type AnalyticsMetricSelection,
  type MetricSeries,
} from '../lib/analytics-metrics.ts';
import AnalyticsSlotChart from './AnalyticsSlotChart.vue';

/** Average-activity-per-weekday bars (single metric) or overlaid lines (all). */
defineProps<{
  series: MetricSeries;
  metric: AnalyticsMetricSelection;
}>();

const ticks = Array.from({ length: WEEKDAYS_PER_WEEK }, (_, i) => i);
const { t, locale } = useI18n();

// Localized short weekday labels. The week starts on the locale's first day
// when the runtime knows it (most of the app's locales start Monday).
const firstDay = computed(() => {
  try {
    const calendar: Intl.Locale & { weekInfo?: { firstDay: number } } = new Intl.Locale(locale.value);
    const info = calendar.getWeekInfo?.() ?? calendar.weekInfo;
    if (info?.firstDay) return info.firstDay === 7 ? 0 : info.firstDay;
  } catch {
    // weekInfo unsupported — Monday start is right for most of the app's locales
  }
  return 1;
});
// Weekday indices (0 = Sunday) in display order — every series and label
// below follows this order, so bars and labels never drift apart.
const order = computed(() => Array.from({ length: WEEKDAYS_PER_WEEK }, (_, index) => (firstDay.value + index) % WEEKDAYS_PER_WEEK));
const weekdayLabels = computed(() => {
  const formatter = new Intl.DateTimeFormat(locale.value, { weekday: 'short', timeZone: 'UTC' });
  // 2026-11-23 is a Monday: weekday w sits (w + 6) % 7 days after it.
  const mondayUtc = Date.UTC(2026, 10, 23);
  return order.value.map((weekday) => formatter.format(new Date(mondayUtc + ((weekday + 6) % WEEKDAYS_PER_WEEK) * 86_400_000)));
});
</script>

<template>
  <AnalyticsSlotChart
    :title="t('analytics.activity.weekdayPattern')"
    :series="series"
    :metric="metric"
    :order="order"
    :labels="weekdayLabels"
    :tick-indices="ticks"
  />
</template>
