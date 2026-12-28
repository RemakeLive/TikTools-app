<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { AnalyticsSummaryData } from '@shared/messages.ts';
import { cachedNumberFormat, formatCount } from '@/shared/lib/intl.ts';
import BaseDateText from '@/shared/ui/date-text/BaseDateText.vue';
import { formatHourLabel, metricColor, type AnalyticsMetricSelection } from '../lib/analytics-metrics.ts';
import { hourTotals, summarizeDaySeries, summarizeHourlySeries } from '../lib/analytics-insights.ts';

const props = defineProps<{
  summary: AnalyticsSummaryData;
  metric: AnalyticsMetricSelection;
}>();

const { t, locale } = useI18n();

// Keep the time highlights in the same unit as the chart. The all-metrics
// overlay has no single peak because its series measure different quantities.
const day = computed(() => {
  const { metric, summary } = props;
  if (metric === 'all' || summary.startDay === summary.endDay) return;
  return summarizeDaySeries(summary.days, summary.startDay, summary.endDay, metric);
});
const hour = computed(() => {
  if (props.metric === 'all') return;
  return summarizeHourlySeries(hourTotals(props.summary.hours, props.metric));
});
const perSession = computed(() => {
  const { metric, summary } = props;
  if (metric === 'all' || metric === 'peakViewers' || summary.sessions < 2) return;
  return cachedNumberFormat(locale.value, { maximumFractionDigits: 1 }).format(summary.totals[metric] / summary.sessions);
});

// Event counts share a denominator. Raw gift and like quantities do not.
const mix = computed(() => {
  const { chats, likeEvents, giftEvents } = props.summary.totals;
  const total = chats + giftEvents + likeEvents;
  const percent = cachedNumberFormat(locale.value, { style: 'percent', maximumFractionDigits: 1 });
  const entries = [
    { key: 'chats', label: t('analytics.metrics.chats'), value: chats, color: metricColor.chats },
    { key: 'giftEvents', label: t('analytics.facts.giftEvents'), value: giftEvents, color: metricColor.gifts },
    { key: 'likeEvents', label: t('analytics.facts.likeEvents'), value: likeEvents, color: metricColor.likes },
  ];
  return entries.filter(entry => entry.value > 0).map(entry => ({
    ...entry, width: `${entry.value / total * 100}%`, percentage: percent.format(entry.value / total),
  }));
});
const social = computed(() =>
  (['follows', 'shares', 'joins'] as const).map((key) => ({ key, label: t(`analytics.facts.${key}`), value: props.summary.totals[key] })),
);
</script>

<template>
  <div class="insights">
    <dl class="insights__rows">
      <div v-if="day && day.peakDay !== null && day.peakValue > 0" class="insights__row">
        <dt>{{ t('analytics.insights.bestDay') }}</dt>
        <dd>
          <BaseDateText :value="day.peakDay * 86400" utc />
          · {{ formatCount(day.peakValue, locale) }}
        </dd>
      </div>
      <div v-if="hour && hour.peakHour !== null" class="insights__row">
        <dt>{{ t('analytics.insights.peakHour') }}</dt>
        <dd>{{ formatHourLabel(hour.peakHour) }} · {{ formatCount(hour.peakValue, locale) }}</dd>
      </div>
      <div v-if="perSession" class="insights__row">
        <dt>{{ t('analytics.insights.perSession') }}</dt>
        <dd>{{ perSession }}</dd>
      </div>
      <div class="insights__row">
        <dt>{{ t('analytics.insights.sessions') }}</dt>
        <dd>{{ formatCount(summary.sessions, locale) }}</dd>
      </div>
    </dl>
    <section v-if="mix.length" class="insights__mix">
      <h3>{{ t('analytics.insights.mix') }}</h3>
      <div class="insights__mix-bar" aria-hidden="true">
        <span v-for="entry in mix" :key="entry.key" :style="{ width: entry.width, background: entry.color }" />
      </div>
      <dl class="insights__rows">
        <div v-for="entry in mix" :key="entry.key" class="insights__mix-entry">
          <dt>
            <span class="insights__mix-dot" :style="{ background: entry.color }" aria-hidden="true" />
            {{ entry.label }}
          </dt>
          <dd>{{ formatCount(entry.value, locale) }} <span>{{ entry.percentage }}</span></dd>
        </div>
      </dl>
    </section>
    <dl class="insights__social">
      <div v-for="row in social" :key="row.key">
        <dt>{{ row.label }}</dt>
        <dd>{{ formatCount(row.value, locale) }}</dd>
      </div>
    </dl>
  </div>
</template>
