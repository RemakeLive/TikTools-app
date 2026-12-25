<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { RankingDefinition } from '@/entities/ranking/types.ts';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import BasePanel from '@/shared/ui/panel/BasePanel.vue';
import type { RankingSnapshot } from '@/entities/ranking/model/ranking-controller.ts';
import { rankingSummary } from '../lib/metric-labels.ts';
import StatusBadge from './StatusBadge.vue';

const props = defineProps<{ ranking: RankingDefinition; snapshot: RankingSnapshot | null; busy: boolean }>();
const emit = defineEmits<{ edit: []; operation: [method: 'pause' | 'resume' | 'reset']; refresh: [] }>();
const { t } = useI18n();
const maximum = computed(() => Math.max(1, ...(props.snapshot?.entries.map((entry) => entry.score) ?? [])));
const degraded = computed(() => props.snapshot?.integrityStatus === 'degraded');
const status = computed(() => {
  if (!props.snapshot) return null;
  if (props.snapshot.paused) return { label: t('rankingsPage.status.paused'), tone: 'muted' as const };
  return degraded.value ? { label: t('rankingsPage.status.degraded'), tone: 'warn' as const } : { label: t('rankingsPage.status.running'), tone: 'ok' as const };
});
</script>

<template>
  <BasePanel
    :title="ranking.id"
    :subtitle="rankingSummary(t, ranking)"
  >
    <template #actions>
      <StatusBadge
        v-if="status"
        :label="status.label"
        :tone="status.tone"
      />
    </template>
    <div class="ranking-detail">
      <template v-if="snapshot">
        <dl class="ranking-detail__stats">
          <div><dt>{{ t('rankingsPage.detail.participants') }}</dt><dd>{{ snapshot.totalParticipants.toLocaleString() }}</dd></div>
          <div><dt>{{ t('rankingsPage.detail.total') }}</dt><dd>{{ snapshot.totalScore.toLocaleString() }}</dd></div>
        </dl>
        <p
          v-if="degraded"
          class="ranking-detail__muted"
        >
          {{ t('rankingsPage.detail.issues', { rejected: snapshot.rejected, dropped: snapshot.dropped, limited: snapshot.limited, cooldown: snapshot.cooldownRejected }) }}
        </p>
        <ol
          v-if="snapshot.entries.length"
          class="ranking-detail__leaderboard"
        >
          <li
            v-for="entry in snapshot.entries"
            :key="entry.key"
          >
            <span class="ranking-detail__leaderboard-rank">{{ entry.rank }}</span>
            <span class="ranking-detail__leaderboard-name">{{ entry.label }} — {{ entry.score }}</span>
            <span
              class="ranking-detail__leaderboard-bar"
              :style="{ width: `${(entry.score / maximum) * 100}%` }"
            />
          </li>
        </ol>
        <p
          v-else
          class="ranking-detail__muted"
        >
          {{ t('rankingsPage.detail.noEntries') }}
        </p>
      </template>
      <div class="ranking-detail__actions">
        <BaseButton
          :disabled="busy"
          @click="emit('operation', snapshot?.paused ? 'resume' : 'pause')"
        >
          {{ snapshot?.paused ? t('rankingsPage.detail.resume') : t('rankingsPage.detail.pause') }}
        </BaseButton>
        <BaseButton
          :disabled="busy || !snapshot?.paused"
          :title="snapshot?.paused ? undefined : t('rankingsPage.detail.editHint')"
          @click="emit('edit')"
        >
          {{ t('rankingsPage.detail.edit') }}
        </BaseButton>
        <BaseButton
          :disabled="busy"
          @click="emit('operation', 'reset')"
        >
          {{ t('rankingsPage.detail.reset') }}
        </BaseButton>
        <BaseButton
          :disabled="busy"
          @click="emit('refresh')"
        >
          {{ t('rankingsPage.detail.refresh') }}
        </BaseButton>
      </div>
    </div>
  </BasePanel>
</template>
