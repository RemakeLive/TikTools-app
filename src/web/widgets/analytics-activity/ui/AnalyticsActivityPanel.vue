<script setup lang="ts">
import { useAnalyticsMetrics } from '@/entities/analytics/model/metric-selection.ts';
import { computed, ref, type Component } from 'vue';
import { useI18n } from 'vue-i18n';
import type { AnalyticsSummaryData } from '@shared/messages.ts';
import {
  dayRowsToWeekdaySeries,
  hourRowsToSeries,
  metricColor,
  type AnalyticsMetric,
  type AnalyticsMetricSelection,
} from '@/entities/analytics/lib/analytics-metrics.ts';
import { formatZoneShort, isSingleDaySpan, systemDay } from '@/entities/analytics/lib/analytics-range.ts';
import AnalyticsDailyChart from '@/entities/analytics/ui/AnalyticsDailyChart.vue';
import AnalyticsHourlyChart from '@/entities/analytics/ui/AnalyticsHourlyChart.vue';
import AnalyticsWeekdayChart from '@/entities/analytics/ui/AnalyticsWeekdayChart.vue';
import { useElementWidth } from '@/shared/composables/element-width.ts';
import { analyticsCopy } from '@/entities/analytics/lib/copy.ts';
import AnalyticsInsights from '@/entities/analytics/ui/AnalyticsInsights.vue';
import BaseEmptyState from '@/shared/ui/empty-state/BaseEmptyState.vue';
import BaseDateText from '@/shared/ui/date-text/BaseDateText.vue';
import IconChat from '@/shared/ui/icon/icons/IconChat.vue';
import IconCoins from '@/shared/ui/icon/icons/IconCoins.vue';
import IconHeart from '@/shared/ui/icon/icons/IconHeart.vue';
import IconDiamond from '@/shared/ui/icon/icons/IconDiamond.vue';
import IconEye from '@/shared/ui/icon/icons/IconEye.vue';
import IconLayers from '@/shared/ui/icon/icons/IconLayers.vue';
import BaseIconSelect from '@/shared/ui/menu/BaseIconSelect.vue';
import BasePanel from '@/shared/ui/panel/BasePanel.vue';
import BaseSegmented from '@/shared/ui/segmented/BaseSegmented.vue';

const analyticsMetrics = useAnalyticsMetrics();
const props = defineProps<{
  summary: AnalyticsSummaryData;
  previous: AnalyticsSummaryData | null;
}>();

/** The charted metric is picked here, in the panel it affects — not by the KPI cards. */
const metric = defineModel<AnalyticsMetricSelection>('metric', { required: true });
const { t, locale } = useI18n();
const plot = ref<HTMLElement | null>(null);
const plotWidth = useElementWidth(plot);
const narrowPicker = computed(() => plotWidth.value > 0 && plotWidth.value < 680);
const copy = computed(() => analyticsCopy(locale.value));
const span = computed(() => ({ startDay: props.summary.startDay, endDay: props.summary.endDay }));
const singleDay = computed(() => isSingleDaySpan(span.value));
const isToday = computed(() => singleDay.value && props.summary.startDay === systemDay(Date.now()));
const hourly = computed(() => hourRowsToSeries(props.summary.hours));
const weekdays = computed(() => dayRowsToWeekdaySeries(props.summary.days, props.summary.startDay, props.summary.endDay));
const selected = computed(() => metric.value === 'all' ? analyticsMetrics : [metric.value]);
const hasHourly = computed(() => selected.value.some(key => hourly.value[key].some(count => count > 0)));
const hasDaily = computed(() => selected.value.some(key => props.summary.days.some(day => day[key] > 0)));
const compare = computed(() => metric.value !== 'all' && selected.value.some(key => props.previous?.days.some(day => day[key] > 0)));
const zoneSuffix = computed(() => formatZoneShort(locale.value));
// Every option carries its metric icon tinted in the chart color, so the
// picker itself is the legend — no separate swatch row repeating the labels.
const metricIcons: Record<AnalyticsMetric, Component> = {
  chats: IconChat,
  gifts: IconCoins,
  likes: IconHeart,
  diamonds: IconDiamond,
  peakViewers: IconEye,
};
const metricOptions = computed(() => [
  { value: 'all' as const, label: t('analytics.metrics.all'), icon: IconLayers },
  ...analyticsMetrics.map((value) => ({
    value,
    label: t(`analytics.metrics.${value}`),
    icon: metricIcons[value],
    color: metricColor[value],
  })),
]);
</script>

<template>
  <div class="activity-panel">
    <div class="activity-panel__grid">
      <BasePanel
        data-guide="analytics-activity"
        class="activity-panel__timeline"
        :title="isToday ? t('analytics.activity.today') : t('analytics.activity.title')"
      >
        <template #subtitle>
          <BaseDateText
            :value="summary.startDay * 86400"
            :end-value="singleDay ? undefined : summary.endDay * 86400"
            utc
          />
          <template v-if="singleDay && zoneSuffix"> · {{ zoneSuffix }}</template>
        </template>
        <template #actions>
          <BaseIconSelect
            v-if="narrowPicker"
            :model-value="metric"
            :options="metricOptions"
            :label="t('analytics.metricPicker')"
            placement="bottom-start"
            @update:model-value="metric = $event as AnalyticsMetricSelection"
          />
          <BaseSegmented
            v-else
            v-model="metric"
            :options="metricOptions"
            size="sm"
            :aria-label="t('analytics.metricPicker')"
          />
        </template>
        <div ref="plot" class="activity-panel__plot">
          <AnalyticsHourlyChart
            v-if="singleDay && hasHourly"
            :series="hourly"
            :metric="metric"
          />
          <AnalyticsDailyChart
            v-else-if="!singleDay && (hasDaily || compare)"
            :days="summary.days"
            :span="span"
            :metric="metric"
            :previous-days="previous?.days"
          />
          <BaseEmptyState
            v-else
            inline
            :title="singleDay && hasDaily && !summary.hours.length ? t('analytics.activity.noHourly') : copy.noSamples"
          />
          <div v-if="!singleDay && compare" class="activity-panel__reference">
            {{ t('analytics.comparePrevious') }}
            <BaseDateText v-if="previous" :value="previous.startDay * 86400" :end-value="previous.endDay * 86400" utc />
          </div>
        </div>
      </BasePanel>
      <BasePanel
        data-guide="analytics-facts"
        :title="t('analytics.insights.title')"
        :subtitle="metric === 'all' ? undefined : t(`analytics.metrics.${metric}`)"
      >
        <AnalyticsInsights :summary="summary" :metric="metric" />
      </BasePanel>
    </div>
    <div v-if="!singleDay && (hasHourly || hasDaily)" class="activity-panel__patterns">
      <BasePanel
        v-if="hasHourly"
        class="activity-panel__pattern"
        :title="t('analytics.activity.pattern')"
        :subtitle="zoneSuffix"
      >
        <AnalyticsHourlyChart :series="hourly" :metric="metric" />
        <p class="activity-panel__note">
          {{ metric === 'peakViewers' ? copy.hourlyPeak : t('analytics.activity.patternHint') }}
        </p>
      </BasePanel>
      <BasePanel v-if="hasDaily" class="activity-panel__pattern" :title="t('analytics.activity.weekdayPattern')">
        <AnalyticsWeekdayChart :series="weekdays" :metric="metric" />
        <p class="activity-panel__note">
          {{ t('analytics.activity.weekdayPatternHint') }}
        </p>
      </BasePanel>
    </div>
  </div>
</template>
