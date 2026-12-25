<script setup lang="ts">
import { computed } from 'vue';
import { RankList } from '@remakelive/ui';
import { useI18n } from 'vue-i18n';
import { formatCount } from '@/shared/lib/intl.ts';
import type { ViewerIdentity } from '../lib/viewer-profile.ts';
import ViewerAvatar from './ViewerAvatar.vue';

export interface ViewerRankEntry {
  key: string;
  rank: number;
  uniqueId: string;
  nickname?: string;
  avatarUrl?: string;
  score: number;
}

const props = withDefaults(
  defineProps<{
    entries: readonly ViewerRankEntry[];
    caption?: string;
    empty: string;
    /** Extra class prefix kept for callers and tests (`<prefix>__row`). */
    prefix?: string;
    images?: boolean;
  }>(),
  { caption: '', prefix: '', images: true },
);

const emit = defineEmits<{ select: [viewer: ViewerIdentity] }>();
const { locale } = useI18n();

const displayName = (entry: ViewerRankEntry): string =>
  entry.nickname && entry.nickname !== entry.uniqueId ? entry.nickname : `@${entry.uniqueId}`;
const rows = computed(() => props.entries.map((entry) => ({
  key: entry.key,
  rank: entry.rank,
  label: displayName(entry),
  title: entry.nickname || entry.uniqueId,
  score: entry.score > 0 ? formatCount(entry.score, locale.value) : undefined,
  viewer: { uniqueId: entry.uniqueId, nickname: entry.nickname, avatarUrl: entry.avatarUrl },
})));
</script>

<template>
  <RankList
    class-prefix="viewer-rank"
    :prefix="prefix"
    :entries="rows"
    :caption="caption"
    :empty="empty"
    @select="emit('select', $event.viewer)"
  >
    <template #avatar="{ entry }">
      <ViewerAvatar
        :handle="entry.viewer.uniqueId"
        :src="images ? entry.viewer.avatarUrl : undefined"
      />
    </template>
  </RankList>
</template>
