<script setup lang="ts">
import { useHostedWorkspace } from '@/shared/model/hosted-workspace.ts';
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { TopViewerPayload, ViewerRecord } from '@/types.ts';
import type { RankingSnapshot } from '@/entities/ranking/model/ranking-controller.ts';
import { rankedViewers } from '../lib/top-viewers.ts';
import type { ViewerIdentity } from '../lib/viewer-profile.ts';
import ViewerRankList from './ViewerRankList.vue';

const props = withDefaults(
  defineProps<{
    topViewers: readonly TopViewerPayload[];
    leaderboard: readonly ViewerRecord[];
    ranking?: RankingSnapshot | null;
    images?: boolean;
  }>(),
  { images: true, ranking: null },
);

const emit = defineEmits<{ select: [viewer: ViewerIdentity] }>();
const { t } = useI18n();
const entries = computed(() => rankedViewers(props.topViewers, props.leaderboard, props.ranking));
const SOURCE_LABELS = {
  ranking: 'feed.viewers.sourceRanking',
  tiktok_room: 'feed.viewers.sourceTikTok',
  loyalty_points: 'feed.viewers.sourcePoints',
} as const;
const hosted = useHostedWorkspace();
const caption = computed(() => {
  const source = entries.value[0]?.provenance;
  if (source === 'tiktok_room' && hosted) return t(SOURCE_LABELS.loyalty_points);
  return source ? t(SOURCE_LABELS[source]) : '';
});
</script>

<template>
  <ViewerRankList
    prefix="top-viewers"
    :entries="entries"
    :caption="caption"
    :empty="t('feed.viewers.empty')"
    :images="images"
    @select="emit('select', $event)"
  />
</template>
