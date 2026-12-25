<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { analyticsRangeKeys, isoDateToDay, type AnalyticsRangeKey } from '@/entities/analytics/lib/analytics-range.ts';
import { DateRangePresets } from '@remakelive/ui';
import IconClock from '@/shared/ui/icon/icons/IconClock.vue';
import BaseDateText from '@/shared/ui/date-text/BaseDateText.vue';

const props = defineProps<{ compact?: boolean }>();
const range = defineModel<AnalyticsRangeKey>('range', { required: true });
const start = defineModel<string>('start', { required: true });
const end = defineModel<string>('end', { required: true });

const { t } = useI18n();
const options = computed(() => analyticsRangeKeys.map((key) => ({ value: key, label: t(`analytics.ranges.${key}`) })));

const startDay = computed(() => isoDateToDay(start.value) ?? 0);
const endDay = computed(() => isoDateToDay(end.value) ?? 0);

</script>

<template>
  <DateRangePresets
    v-model="range"
    v-model:start="start"
    v-model:end="end"
    class="range-bar"
    :compact="props.compact ?? false"
    :options="options"
    custom-value="custom"
    :aria-label="t('analytics.rangeLabel')"
    :custom-label="t('analytics.ranges.custom')"
    :from-label="t('analytics.ranges.from')"
    :to-label="t('analytics.ranges.to')"
    picker-class="range-bar__select"
    popup-class="popup-list"
    trigger-class="range-bar__trigger"
    custom-class="range-bar__custom"
    popover-class="range-bar__popover"
  >
    <template #trigger>
      <IconClock class="range-bar__clock" />
      <BaseDateText
        class="range-bar__dates"
        :value="startDay * 86400"
        :end-value="endDay * 86400"
        utc
      />
      <svg
        class="range-bar__caret"
        viewBox="0 0 12 12"
        aria-hidden="true"
      ><path
        d="M2.5 4.5 6 8l3.5-3.5"
        fill="none"
        stroke="currentColor"
        stroke-width="1.4"
      /></svg>
    </template>
  </DateRangePresets>
</template>
