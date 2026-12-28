<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import BasePanel from '@/shared/ui/panel/BasePanel.vue';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import { activities, type Activity, type useWebActivity } from './activity.ts';
import { webAppCopy } from './copy.ts';
import type { Locale } from '@/shared/i18n/supported-locales.ts';

const props = defineProps<{
  page: string;
  activity: ReturnType<typeof useWebActivity>;
  locale: Locale;
  installed: boolean;
}>();
const { t } = useI18n();
const router = useRouter();
const copy = computed(() => webAppCopy[props.locale]);
const { rates, totals, points } = props.activity;
const peak = computed(() => Math.max(...Object.values(totals), 1));
function label(key: Activity) {
  return key === 'gift' ? t('feed.filters.gift') : t('points.rules.sources.' + key + '.label');
}
function change(key: Activity, event: Event) {
  if (!(event.target instanceof HTMLInputElement)) return;
  const input = event.target;
  if (input.validity.valid) rates[key] = input.valueAsNumber;
  input.value = String(rates[key]);
}
</script>

<template>
  <div class="web-pages">
    <div class="web-content">
      <h1>{{ t('navigation.' + (page === 'behavior' ? 'automations' : page)) }}</h1>
      <p>{{ copy.sessionHint }}</p>
      <BasePanel v-if="page === 'behavior'" :title="t('points.rules.title')">
        <label v-for="key in activities" :key="key" class="web-metric">
          {{ label(key) }}
          <input type="number" min="0" max="10000" step="1" required :value="rates[key]" @change="change(key, $event)" />
          {{ t('navigation.points') }}
        </label>
      </BasePanel>
      <BasePanel v-else-if="page === 'analytics'" :title="t('analytics.insights.mix')">
        <div v-for="key in activities" :key="key" class="web-metric">
          <span>{{ label(key) }}</span>
          <meter min="0" :max="peak" :value="totals[key]" :aria-label="label(key)" />
          <strong>{{ totals[key].toLocaleString(locale) }}</strong>
        </div>
      </BasePanel>
      <BasePanel v-else :title="t('points.leaderboard.title')">
        <p v-if="!points.leaderboard.length">{{ t('points.leaderboard.empty') }}</p>
        <ol v-else>
          <li v-for="viewer in points.leaderboard" :key="viewer.uniqueId" class="web-metric">
            <strong>{{ viewer.nickname }}</strong>
            <span>@{{ viewer.uniqueId }}</span>
            <b>{{ viewer.points.toLocaleString(locale) }} {{ t('navigation.points') }}</b>
          </li>
        </ol>
      </BasePanel>
      <div v-if="page === 'behavior'" class="web-row">
        <BaseButton @click="router.push(installed ? '/stage' : '/plugins')">{{ copy.stageAlerts }}</BaseButton>
        <p>{{ copy.listen }}</p>
      </div>
      <BaseButton v-else @click="router.push('/automations')">{{ t('points.rules.title') }}</BaseButton>
    </div>
  </div>
</template>
