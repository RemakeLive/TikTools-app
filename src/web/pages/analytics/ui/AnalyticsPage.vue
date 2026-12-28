<script setup lang="ts">
import { AdaptiveHeader, DataFilterBar } from '@remakelive/ui';
import { storeToRefs } from 'pinia';
import { computed, inject, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { routerKey } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { useConnectionStore } from '@/entities/connection/model/connection-store.ts';
import { analyticsMetrics, isAnalyticsMetricSelection, type AnalyticsMetricSelection } from '@/entities/analytics/lib/analytics-metrics.ts';
import { provideAnalyticsMetrics } from '@/entities/analytics/model/metric-selection.ts';
import { analyticsCopy } from '@/entities/analytics/lib/copy.ts';
import { useHostedWorkspace } from '@/shared/model/hosted-workspace.ts';
import {
  analyticsRangeKeys,
  dayToIsoDate,
  formatDayDate,
  isSingleDaySpan,
  isoDateToDay,
  resolveAnalyticsRange,
  systemDay,
  type AnalyticsRangeKey,
} from '@/entities/analytics/lib/analytics-range.ts';
import { useAnalyticsStore } from '@/entities/analytics/model/analytics-store.ts';
import AnalyticsContributorsTable from '@/entities/analytics/ui/AnalyticsContributorsTable.vue';
import AnalyticsSessionsTable from '@/entities/analytics/ui/AnalyticsSessionsTable.vue';
import AnalyticsMetricStrip from '@/entities/analytics/ui/AnalyticsMetricStrip.vue';
import { formatCount } from '@/shared/lib/intl.ts';
import { useGuideActions } from '@/features/guided-help/model/use-guide-actions.ts';
import { guideAction, guideScope as guideScopeNames } from '@/features/guided-help/model/guide-vocabulary.ts';
import { loadViewState } from '@/shared/lib/view-state.ts';
import { usePersistentViewState } from '@/shared/composables/use-persistent-view-state.ts';
import AnalyticsRangeBar from '@/features/select-analytics-range/ui/AnalyticsRangeBar.vue';
import BaseAlert from '@/shared/ui/alert/BaseAlert.vue';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import BaseIconButton from '@/shared/ui/button/BaseIconButton.vue';
import BaseEmptyState from '@/shared/ui/empty-state/BaseEmptyState.vue';
import IconChart from '@/shared/ui/icon/icons/IconChart.vue';
import IconHistory from '@/shared/ui/icon/icons/IconHistory.vue';
import IconUsers from '@/shared/ui/icon/icons/IconUsers.vue';
import IconRefresh from '@/shared/ui/icon/icons/IconRefresh.vue';
import IconSearch from '@/shared/ui/icon/icons/IconSearch.vue';
import BasePanel from '@/shared/ui/panel/BasePanel.vue';
import BaseTabs from '@/shared/ui/tabs/BaseTabs.vue';
import type { TableSort } from '@/shared/ui/table/table-types.ts';
import BaseTextField from '@/shared/ui/text-field/BaseTextField.vue';
import AnalyticsActivityPanel from '@/widgets/analytics-activity/ui/AnalyticsActivityPanel.vue';

const { t, locale } = useI18n();
const copy = computed(() => analyticsCopy(locale.value));
const router = inject(routerKey, null);
const hosted = useHostedWorkspace();
// The guest provider supplies gift counts, but never the diamond value.
const availableMetrics = hosted ? analyticsMetrics.filter(value => value !== 'diamonds') : analyticsMetrics;
provideAnalyticsMetrics(availableMetrics);
const connection = useConnectionStore();
const store = useAnalyticsStore();
const { summary, previous, loading, error } = storeToRefs(store);

const saved = loadViewState().analytics;
const today = systemDay(Date.now());
const savedRange = saved?.range;
const range = ref<AnalyticsRangeKey>(savedRange !== undefined && analyticsRangeKeys.includes(savedRange) ? savedRange : '7d');
const chosen = ref<AnalyticsMetricSelection | undefined>(
  isAnalyticsMetricSelection(saved?.metric) && (saved.metric === 'all' || availableMetrics.includes(saved.metric))
    ? saved.metric : undefined,
);
// Start with a populated chart when the first signal is a gift, like or viewer count.
// Keep an explicit selection even if a later range has no activity for that metric.
const metric = computed<AnalyticsMetricSelection>({
  get: () => chosen.value ?? availableMetrics.find(key => (summary.value?.totals[key] ?? 0) > 0) ?? 'chats',
  set: value => { chosen.value = value; },
});
const query = ref(saved?.contributorQuery ?? '');
const customStart = ref(saved?.customStart ?? dayToIsoDate(today - 6));
const customEnd = ref(saved?.customEnd ?? dayToIsoDate(today));
const sort = ref<TableSort | null>(null);
type AnalyticsTab = 'overview' | 'contributors' | 'sessions';
const savedTab = saved?.tab;
const tab = ref<AnalyticsTab>(savedTab === 'contributors' || savedTab === 'sessions' ? savedTab : 'overview');

const tabOptions = computed(() => [
  { value: 'overview' as const, guide: 'analytics-tab-overview', icon: IconChart, label: t('analytics.tabs.overview') },
  { value: 'contributors' as const, guide: 'analytics-tab-contributors', icon: IconUsers, label: t('analytics.tabs.contributors') },
  { value: 'sessions' as const, guide: 'analytics-tab-sessions', icon: IconHistory, label: t('analytics.tabs.sessions') },
]);

const audienceLabel = computed(() => {
  if (hosted) return '';
  const audience = summary.value?.audience;
  if (!audience || audience.activeViewers <= 0) return '';
  return t('analytics.contributors.audience', {
    active: formatCount(audience.activeViewers, locale.value),
    new: formatCount(audience.newViewers, locale.value),
    returning: formatCount(Math.max(0, audience.activeViewers - audience.newViewers), locale.value),
  });
});

const creator = computed(() => connection.activeCreator);
const span = computed(() => {
  const now = systemDay(Date.now());
  return resolveAnalyticsRange(range.value, now, {
    startDay: isoDateToDay(customStart.value) ?? now,
    endDay: isoDateToDay(customEnd.value) ?? now,
  });
});

const hasData = computed(() => {
  const data = summary.value;
  if (!data) return false;
  return (
    data.days.length > 0 ||
    data.topViewers.length > 0 ||
    data.sessions > 0 ||
    Object.values(data.totals).some((value) => value > 0) ||
    data.hours.some((row) => Object.entries(row).some(([key, value]) => key !== 'hour' && typeof value === 'number' && value > 0))
  );
});

const emptyDescription = computed(() => {
  if (hosted) return hosted.connected.value ? hosted.copy.value.liveEventsEmpty : hosted.copy.value.liveEmpty;
  const data = summary.value;
  if (data && isSingleDaySpan(data)) return t('analytics.empty.today', { date: formatDayDate(data.startDay, locale.value) });
  return t('analytics.empty.hint');
});

function refresh(): void {
  void store.load(creator.value, span.value);
}

if (!hosted) watch([span, creator], refresh, { immediate: true });

// The desktop projection deliberately drops analytics.updated events (they
// fire every few seconds during a stream), so the page resyncs itself on a
// slow cadence — only while visible, cheap enough for the local host and
// race-safe because the store keeps the newest request only.
const POLL_MS = 30_000;
let poll: ReturnType<typeof setInterval> | null = null;
onMounted(() => {
  if (hosted) return;
  poll = setInterval(() => {
    if (document.visibilityState === 'visible' && creator.value && !loading.value) refresh();
  }, POLL_MS);
});
onBeforeUnmount(() => {
  if (poll) clearInterval(poll);
});

// The tour targets live behind tabs since the redesign: each semantic action
// switches to the tab carrying them and reports already-there as no-progress,
// the same contract the automations page follows.
useGuideActions(guideScopeNames.analytics, {
  [guideAction.analytics.selectOverview]: () => selectTab('overview'),
  [guideAction.analytics.selectContributors]: () => selectTab('contributors'),
  [guideAction.analytics.selectSessions]: () => selectTab('sessions'),
});

function selectTab(next: typeof tab.value): boolean {
  if (tab.value === next) return false;
  tab.value = next;
  return true;
}

function viewAllContributors(): void {
  query.value = '';
  selectTab('contributors');
}

usePersistentViewState('analytics', () => ({
  range: range.value,
  metric: chosen.value,
  contributorQuery: query.value,
  customStart: customStart.value,
  customEnd: customEnd.value,
  tab: tab.value,
}), [range, chosen, query, customStart, customEnd, tab]);
</script>

<template>
  <AdaptiveHeader
    v-slot="{ layout }"
    class="analytics-page"
    data-guide-scope="analytics"
    groups=".analytics-page__tabs > .base-tabs__actions, .analytics-page__tabs > .base-tabs__list"
  >
    <BaseAlert
      v-if="error"
      tone="error"
      compact
      :title="error"
    />

    <BaseTabs
      v-model="tab"
      class="analytics-page__tabs"
      :tabs="tabOptions"
      :label="t('analytics.title')"
      collapse-unselected-labels
      list-end
    >
      <template #bar>
        <div class="analytics-page__heading">
          <h1 class="analytics-page__title">
            {{ t('analytics.title') }}
          </h1>
          <BaseIconButton
            v-if="!hosted"
            class="analytics-page__refresh"
            :label="t('analytics.refresh')"
            :disabled="loading"
            @click="refresh"
          >
            <IconRefresh />
          </BaseIconButton>
        </div>
        <div v-if="!hosted" class="analytics-page__controls">
          <AnalyticsRangeBar
            data-guide="analytics-range"
            :compact="layout !== 'full'"
            v-model:range="range"
            v-model:start="customStart"
            v-model:end="customEnd"
          />
        </div>
      </template>
      <template #default="{ value }">
        <BaseEmptyState
          v-if="!summary || !hasData"
          class="analytics-page__empty"
          :title="loading && !summary ? t('analytics.loading') : t('analytics.empty.title')"
          :description="loading && !summary ? undefined : emptyDescription"
        >
          <template #icon>
            <IconChart :size="32" />
          </template>
          <BaseButton v-if="!loading && !hosted && summary && isSingleDaySpan(summary)" @click="range = '7d'">
            {{ t('analytics.ranges.7d') }}
          </BaseButton>
          <BaseButton
            v-else-if="router && !loading && connection.status !== 'connected'"
            variant="primary"
            @click="router.push('/connections')"
          >
            {{ t('navigation.connections') }}
          </BaseButton>
        </BaseEmptyState>
        <div
          v-else-if="value === 'overview'"
          class="analytics-page__tab"
        >
          <p v-if="hosted" class="analytics-page__session">
            <bdi v-if="summary.creatorUniqueId">@{{ summary.creatorUniqueId }}</bdi>
            {{ copy.session }}
          </p>
          <AnalyticsMetricStrip
            data-guide="analytics-metrics"
            :totals="summary.totals"
            :previous-totals="previous?.totals ?? null"
            :days="summary.days"
            :hours="summary.hours"
            :start-day="summary.startDay"
            :end-day="summary.endDay"
          />
          <AnalyticsActivityPanel
            v-model:metric="metric"
            :summary="summary"
            :previous="previous"
          />
          <BasePanel
            v-if="summary.topViewers.length"
            :title="t('analytics.contributors.title')"
            :subtitle="audienceLabel"
            flush
          >
            <template #actions>
              <BaseButton size="sm" @click="viewAllContributors">
                {{ copy.all }}
                ({{ formatCount(summary.topViewers.length, locale) }})
              </BaseButton>
            </template>
            <AnalyticsContributorsTable
              v-model:sort="sort"
              :viewers="summary.topViewers"
              :limit="5"
              query=""
            />
          </BasePanel>
        </div>
        <BasePanel
          v-else-if="value === 'contributors'"
          data-guide="analytics-contributors"
          class="analytics-page__contributors"
          :title="t('analytics.contributors.title')"
          flush
        >
          <template
            v-if="audienceLabel"
            #subtitle
          >
            {{ audienceLabel }}
          </template>
          <template #actions>
            <DataFilterBar :label="t('analytics.contributors.title')">
              <template #search>
                <BaseTextField
                  v-model="query"
                  class="analytics-page__search"
                  type="search"
                  size="sm"
                  :placeholder="t('analytics.contributors.search')"
                  :aria-label="t('analytics.contributors.search')"
                >
                  <template #prefix>
                    <IconSearch />
                  </template>
                </BaseTextField>
              </template>
            </DataFilterBar>
          </template>
          <AnalyticsContributorsTable
            v-model:sort="sort"
            :viewers="summary.topViewers"
            :query="query"
          />
        </BasePanel>
        <BasePanel
          v-else
          data-guide="analytics-sessions"
          :subtitle="!hosted && summary.sessionList?.length ? copy.estimates : undefined"
          :title="t('analytics.sessions.title')"
          flush
        >
          <AnalyticsSessionsTable
            v-if="summary.sessionList?.length"
            :sessions="summary.sessionList"
          />
          <BaseEmptyState
            v-else
            class="analytics-page__sessions-empty"
            inline
            role="none"
            :title="t('analytics.sessions.empty')"
          />
        </BasePanel>
      </template>
    </BaseTabs>
  </AdaptiveHeader>
</template>
