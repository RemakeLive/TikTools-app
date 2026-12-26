<script setup lang="ts">
import BaseEmptyState from '@/shared/ui/empty-state/BaseEmptyState.vue';
import { Badge } from '@remakelive/ui';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import { computed, onBeforeUnmount, onMounted, ref, watch, nextTick } from 'vue';
import { useI18n } from 'vue-i18n';
import { eventText, formatEventTime } from '@/entities/live-event/lib/event-text.ts';
import EventDetails from '@/entities/live-event/ui/EventDetails.vue';
import type { ViewerIdentity } from '@/entities/viewer/lib/viewer-profile.ts';
import TopViewersList from '@/entities/viewer/ui/TopViewersList.vue';
import { rankingLeaders } from '@/entities/viewer/lib/top-viewers.ts';
import type { RankingSnapshot } from '@/entities/ranking/model/ranking-controller.ts';
import TopLikesList from '@/entities/viewer/ui/TopLikesList.vue';
import ViewerProfile from '@/entities/viewer/ui/ViewerProfile.vue';
import { onSwipe } from '@/shared/lib/touch-gestures.ts';
import IconUsers from '@/shared/ui/icon/icons/IconUsers.vue';
import IconInfo from '@/shared/ui/icon/icons/IconInfo.vue';
import BaseTabs from '@/shared/ui/tabs/BaseTabs.vue';
import BaseIconButton from '@/shared/ui/button/BaseIconButton.vue';
import IconClose from '@/shared/ui/icon/icons/IconClose.vue';
import IconChevronLeft from '@/shared/ui/icon/icons/IconChevronLeft.vue';
import BaseSegmented from '@/shared/ui/segmented/BaseSegmented.vue';
import type { DisplayEvent, LikeLeaderPayload, TopViewerPayload, UserCardUser, ViewerRecord } from '@/types.ts';
import type { InspectorTab } from '../model/inspector-tab.ts';

const props = withDefaults(
  defineProps<{
    event: DisplayEvent | null;
    viewer: UserCardUser | null;
    messages: readonly DisplayEvent[];
    topViewers: readonly TopViewerPayload[];
    likeLeaders: readonly LikeLeaderPayload[];
    leaderboard: readonly ViewerRecord[];
    topRanking?: RankingSnapshot | null;
    likesRanking?: RankingSnapshot | null;
    images?: boolean;
  }>(),
  { images: true, topRanking: null, likesRanking: null },
);

const tab = defineModel<InspectorTab>('tab', { required: true });

const emit = defineEmits<{
  close: [];
  'open-viewer': [viewer: ViewerIdentity];
  'select-event': [event: DisplayEvent];
}>();

const { t, locale } = useI18n();
const viewerMode = ref<'top' | 'likes'>('top');
const viewerModes = computed(() => [
  { value: 'top' as const, label: t('feed.viewers.filterTop') },
  { value: 'likes' as const, label: t('feed.viewers.filterLikes') },
]);

// The host likes ranking is authoritative once provisioned for this room;
// the legacy core projection only covers hosts without the ranking engine.
const likes = computed(() => (props.likesRanking ? rankingLeaders(props.likesRanking) : props.likeLeaders));

// Phones show the inspector as a bottom sheet: swiping its header down
// dismisses it. Bound to the header so scrolling the list never closes it.
const panel = ref<{ $el: HTMLElement } | null>(null);
let disposeSwipe: (() => void) | null = null;
onMounted(() => {
  const header = panel.value?.$el.querySelector('.base-tabs__list');
  if (!header) return;
  disposeSwipe = onSwipe(header, {
    threshold: 40,
    enabled: () => typeof window.matchMedia === 'function' && window.matchMedia('(width < 700px)').matches,
    onSwipe: (direction) => { if (direction === 'down') emit('close'); },
  });
});
onBeforeUnmount(() => disposeSwipe?.());

const lastSelection = ref<'event' | 'user'>('event');
watch(tab, value => {
  if (value !== 'viewers') lastSelection.value = value;
}, { immediate: true });
const destination = computed<'viewers' | 'selection'>({
  get: () => tab.value === 'viewers' ? 'viewers' : 'selection',
  set: value => {
    if (value === 'viewers') tab.value = value;
    else tab.value = props.viewer && (lastSelection.value === 'user' || !props.event) ? 'user' : 'event';
  },
});
const tabs = computed(() => [
  { value: 'viewers' as const, icon: IconUsers, label: t('settingsLayout.workspace.audience'), guide: 'feed-inspector-tab-viewers' },
  { value: 'selection' as const, icon: IconInfo, label: t('settingsLayout.workspace.selection'),
    disabled: !props.event && !props.viewer, guide: 'feed-inspector-tab-event' },
]);

async function backToEvent() {
  tab.value = 'event';
  await nextTick();
  panel.value?.$el.querySelector<HTMLElement>('[data-guide="feed-inspector-open-profile"]')?.focus();
}
</script>

<template>
  <BaseTabs
    ref="panel"
    v-model="destination"
    class="feed-inspector"
    data-guide="feed-inspector"
    :label="t('feed.inspector.title')"
    :tabs="tabs"
  >
    <template #bar>
      <BaseIconButton :label="t('feed.inspector.hide')" size="sm" @click="emit('close')">
        <IconClose />
      </BaseIconButton>
    </template>
    <template #default="{ value }">
      <template v-if="value === 'viewers'">
        <div class="feed-inspector__viewer-bar" data-guide="feed-inspector-viewers">
          <BaseSegmented
            v-model="viewerMode"
            class="feed-inspector__viewer-filter"
            :options="viewerModes"
          />
        </div>
        <TopLikesList
          v-if="viewerMode === 'likes'"
          :leaders="likes"
          :images="images"
          @select="emit('open-viewer', $event)"
        />
        <TopViewersList
          v-else
          :top-viewers="topViewers"
          :leaderboard="leaderboard"
          :ranking="topRanking"
          :images="images"
          @select="emit('open-viewer', $event)"
        />
      </template>
      <template v-else-if="tab === 'event'">
        <EventDetails
          v-if="event"
          data-guide="feed-inspector-details"
          :event="event"
          :images="images"
          @open-viewer="emit('open-viewer', $event)"
        />
        <BaseEmptyState
          v-else
          class="feed-inspector__empty"
          inline
          role="none"
          :title="t('feed.inspector.emptyEvent')"
        />
      </template>
      <template v-else>
        <BaseButton v-if="event" size="sm" variant="ghost" class="feed-inspector__back" @click="backToEvent">
          <template #icon><IconChevronLeft /></template>
          {{ t('settingsLayout.workspace.back') }}
        </BaseButton>
        <ViewerProfile
          v-if="viewer"
          data-guide="feed-inspector-profile"
          :viewer="viewer"
          :images="images"
        >
          <section class="feed-inspector__messages">
            <h3 class="feed-inspector__heading">
              {{ t('feed.profile.recentMessages') }}
              <Badge class="feed-inspector__count">{{ messages.length }}</Badge>
            </h3>
            <ol
              v-if="messages.length"
              class="feed-inspector__list"
            >
              <li
                v-for="message in messages"
                :key="message.id"
              >
                <BaseButton
                  class="feed-inspector__message"
                  variant="ghost"
                  @click="emit('select-event', message)"
                >
                  <span class="feed-inspector__message-text">{{ eventText(message, t) }}</span>
                  <time class="feed-inspector__message-time">{{ formatEventTime(message.receivedAt, locale) }}</time>
                </BaseButton>
              </li>
            </ol>
            <BaseEmptyState
              v-else
              class="feed-inspector__empty"
              inline
              role="none"
              :title="t('feed.profile.noMessages')"
            />
          </section>
        </ViewerProfile>
        <BaseEmptyState
          v-else
          class="feed-inspector__empty"
          inline
          role="none"
          :title="t('feed.inspector.emptyUser')"
        />
      </template>
    </template>
  </BaseTabs>
</template>
