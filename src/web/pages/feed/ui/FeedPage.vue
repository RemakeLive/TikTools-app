<script setup lang="ts">
import { storeToRefs } from 'pinia';
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, useTemplateRef, watch } from 'vue';
import { TIKTOK_PROVIDER_ID } from '@/entities/connection/model/provider-manager.ts';
import { useConnectionStore } from '@/entities/connection/model/connection-store.ts';
import { cleanHandle } from '@/entities/live-event/lib/event-text.ts';
import { useLiveFeedStore } from '@/entities/live-event/model/live-feed-store.ts';
import { usePointsStore } from '@/entities/points/model/points-store.ts';
import { useGuideActions } from '@/features/guided-help/model/use-guide-actions.ts';
import { guideAction, guideScope as guideScopeNames } from '@/features/guided-help/model/guide-vocabulary.ts';
import { enrichViewer, sameHandle, type ViewerIdentity } from '@/entities/viewer/lib/viewer-profile.ts';
import { feedDisplayDefaults, loadViewState, saveViewState } from '@/shared/lib/view-state.ts';
import type { DisplayEvent } from '@/types.ts';
import type { InspectorTab } from '@/widgets/feed-inspector/model/inspector-tab.ts';
import FeedInspector from '@/widgets/feed-inspector/ui/FeedInspector.vue';
import LiveFeedPanel from '@/widgets/live-feed/ui/LiveFeedPanel.vue';

const props = defineProps<{ providerId?: string; providerName?: string; roomId?: string }>();
const MESSAGE_HISTORY_LIMIT = 20;

const connection = useConnectionStore();
const liveStore = useLiveFeedStore();
const { events, topViewers, likeLeaders, topRanking, likesRanking, imagesEnabled } = storeToRefs(liveStore);
const { leaderboard } = storeToRefs(usePointsStore());
const external = computed(() => Boolean(props.providerId && props.providerId !== TIKTOK_PROVIDER_ID));
const feedLeaderboard = computed(() => external.value ? [] : leaderboard.value);
const feedEvents = computed(() => {
  if (!props.providerId) return events.value;
  // The store already scopes native events to the current TikTok room.
  if (!external.value) return events.value.filter(event => !event.platform);
  return events.value.filter(event => event.platform === `provider:${props.providerId}` && (!props.roomId || event.roomId === props.roomId));
});

const display = ref(loadViewState().feedDisplay ?? { ...feedDisplayDefaults });
watch(display, value => {
  void liveStore.preserveLayoutAnchor();
  if (!document.documentElement.hasAttribute('data-demo-showcase')) saveViewState('feedDisplay', value);
}, { deep: true });
let origin: HTMLElement | null = null;
function rememberOrigin(control: EventTarget | null) {
  if (control instanceof HTMLElement && control.closest('.feed-page__stream')) origin = control;
}
function closeInspector() {
  inspectorOpen.value = false;
  void nextTick(() => {
    const alternatives = guideScope.value?.querySelectorAll<HTMLElement>('[data-guide="feed-inspector-toggle"], [data-guide="feed-more"]');
    const control = origin?.isConnected && origin.getClientRects().length
      ? origin : Array.from(alternatives ?? []).find(element => element.getClientRects().length);
    control?.focus({ preventScroll: true });
    origin = null;
  });
}
const inspectorOpen = ref(loadViewState().aside?.open ?? !document.documentElement.hasAttribute('data-demo-mobile-inspector-closed'));
const tab = ref<InspectorTab>('viewers');
const selectedEventId = ref<number | null>(null);
const selectedEventSnapshot = shallowRef<DisplayEvent | null>(null);
const selectedViewer = shallowRef<ViewerIdentity | null>(null);
const profileBack = ref<'viewers' | 'event' | 'feed' | null>(null);

function focusInspector(selector: string) {
  void nextTick(() => guideScope.value?.querySelector<HTMLElement>(`.feed-page__inspector ${selector}`)?.focus({ preventScroll: true }));
}

function focusOverlayTab() {
  if (window.matchMedia?.('(width < 900px)').matches) focusInspector('[role="tab"][aria-selected="true"]');
}

function toggleInspector(trigger: EventTarget | null) {
  rememberOrigin(trigger);
  if (inspectorOpen.value) closeInspector();
  else {
    inspectorOpen.value = true;
    focusOverlayTab();
  }
}

const selectedEvent = computed(() => {
  if (selectedEventId.value === null) return null;
  // Keep showing the selected row even after retention evicts it from the
  // visible buffer, instead of flashing "ya no está en el búfer".
  return feedEvents.value.find((event) => event.id === selectedEventId.value) ?? selectedEventSnapshot.value;
});
const viewer = computed(() => (selectedViewer.value ? enrichViewer(selectedViewer.value, feedLeaderboard.value) : null));
const viewerMessages = computed<DisplayEvent[]>(() => {
  const current = selectedViewer.value;
  if (!current) return [];
  return feedEvents.value
    .filter((event) => event.kind === 'chat' && sameHandle(event.author, current.uniqueId))
    .slice(-MESSAGE_HISTORY_LIMIT)
    .reverse();
});

function selectEvent(event: DisplayEvent): void {
  selectedEventId.value = event.id;
  selectedEventSnapshot.value = { ...event };
  tab.value = 'event';
  profileBack.value = null;
  inspectorOpen.value = true;
}

function openViewer(identity: ViewerIdentity, from: 'viewers' | 'event' | 'feed' = 'feed'): void {
  profileBack.value = from;
  selectedViewer.value = identity;
  tab.value = 'user';
  inspectorOpen.value = true;
}

function selectFromFeed(event: DisplayEvent, trigger: EventTarget | null) {
  rememberOrigin(trigger);
  selectEvent(event);
  focusOverlayTab();
}

function openViewerFromFeed(identity: ViewerIdentity, trigger: EventTarget | null) {
  rememberOrigin(trigger);
  openViewer(identity);
  focusOverlayTab();
}

function openViewerFromInspector(identity: ViewerIdentity) {
  openViewer(identity, tab.value === 'event' ? 'event' : 'viewers');
  focusInspector('.feed-inspector__back');
}

function selectFromInspector(event: DisplayEvent) {
  selectEvent(event);
  focusInspector('[role="tab"][aria-selected="true"]');
}

function backFromProfile() {
  const from = profileBack.value;
  if (from === 'feed') { closeInspector(); return; }
  tab.value = from ?? 'viewers';
  void nextTick(() => {
    const selector = from === 'event' ? '[data-guide="feed-inspector-open-profile"]' : '[data-guide="feed-inspector-tab-viewers"]';
    guideScope.value?.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true });
  });
}

// The showcase is a scripted presentation. Its temporary choices must
// not replace the visitor's saved inspector preference for this instance.
watch(inspectorOpen, (open) => {
  if (!document.documentElement.hasAttribute('data-demo-showcase')) saveViewState('aside', { open });
});

watch([() => props.providerId, () => props.roomId], () => {
  if (liveStore.autoScroll) liveStore.scrollToBottom();
}, { flush: 'post' });

watch(feedEvents, (list) => {
  if (selectedEventId.value === null) return;
  const live = list.find((event) => event.id === selectedEventId.value);
  if (live) selectedEventSnapshot.value = { ...live };
});

watch(
  [() => props.providerId, () => props.roomId, () => external.value ? undefined : connection.activeCreator],
  () => {
    selectedEventId.value = null;
    selectedEventSnapshot.value = null;
    selectedViewer.value = null;
    profileBack.value = null;
    tab.value = 'viewers';
  },
);

function onKeydown(event: KeyboardEvent): void {
  if (event.key !== 'Escape' || !inspectorOpen.value || event.defaultPrevented) return;
  if (!guideScope.value?.isConnected || document.querySelector('dialog[open]')) return;
  closeInspector();
}

const guideScope = useTemplateRef<HTMLElement>('guideScope');
let overlapObserver: ResizeObserver | undefined;

function observeInspectorOverlap() {
  overlapObserver?.disconnect();
  const feed = guideScope.value?.querySelector<HTMLElement>('.feed-page__stream');
  const stream = feed?.querySelector<HTMLElement>('.live-feed__stream');
  if (!feed || !stream) return;
  const sheet = guideScope.value?.querySelector<HTMLElement>('.feed-page__inspector');
  const update = () => {
    let overlap = 0;
    let headerCovered = false;
    let streamCovered = false;
    if (sheet && getComputedStyle(sheet).position === 'fixed') {
      const viewport = stream.getBoundingClientRect();
      const edge = sheet.getBoundingClientRect().top;
      overlap = Math.ceil(Math.max(0, Math.min(viewport.height, viewport.bottom - edge)));
      headerCovered = edge < viewport.top;
      // A sliver of the stream cannot expose a usable keyboard focus target.
      streamCovered = overlap > 0 && viewport.height - overlap < 24;
    }
    feed.inert = headerCovered;
    stream.inert = streamCovered && !headerCovered;
    const value = overlap ? `${overlap}px` : '';
    if (stream.style.getPropertyValue('--feed-inspector-overlap') === value) return;
    void liveStore.preserveLayoutAnchor();
    stream.style.setProperty('--feed-inspector-overlap', value);
  };
  update();
  if (!sheet || typeof ResizeObserver === 'undefined') return;
  overlapObserver = new ResizeObserver(update);
  overlapObserver.observe(stream);
  overlapObserver.observe(sheet);
}

watch(inspectorOpen, observeInspectorOverlap, { flush: 'post' });
useGuideActions(guideScopeNames.feed, {
    [guideAction.feed.closeInspector]: () => {
      if (!inspectorOpen.value) return false;
      closeInspector();
      return true;
    },
    [guideAction.feed.openInspector]: () => {
      if (inspectorOpen.value) return false;
      inspectorOpen.value = true;
      return true;
    },
    [guideAction.feed.showViewers]: () => {
      const wasClosed = !inspectorOpen.value;
      inspectorOpen.value = true;
      if (tab.value === 'viewers') return wasClosed;
      tab.value = 'viewers';
      return true;
    },
    [guideAction.feed.showEvent]: () => {
      if (inspectorOpen.value && tab.value === 'event' && selectedEvent.value) return false;
      const event = selectedEvent.value ?? feedEvents.value[0];
      if (!event) return false;
      selectEvent(event);
      return true;
    },
    [guideAction.feed.showViewer]: () => {
      const event = selectedEvent.value;
      if (tab.value === 'event' && event) {
        openViewer({ uniqueId: cleanHandle(event.author), nickname: event.nickname, avatarUrl: event.avatarUrl }, 'event');
        return true;
      }
      if (!viewer.value) {
        const top = external.value ? undefined : topViewers.value[0] ?? likeLeaders.value[0];
        const first = feedEvents.value[0];
        const identity = top
          ? { uniqueId: top.uniqueId, nickname: top.nickname, ...(top.avatarUrl ? { avatarUrl: top.avatarUrl } : {}) }
          : first ? { uniqueId: first.author, ...(first.nickname ? { nickname: first.nickname } : {}), ...(first.avatarUrl ? { avatarUrl: first.avatarUrl } : {}) } : null;
        if (!identity) return false;
        openViewer(identity);
        return true;
      }
      if (tab.value === 'user' && inspectorOpen.value) return false;
      if (selectedViewer.value) openViewer(selectedViewer.value, 'viewers');
      return true;
    },
}, guideScope);
onMounted(() => {
  observeInspectorOverlap();
  window.addEventListener('keydown', onKeydown);
});
onBeforeUnmount(() => {
  overlapObserver?.disconnect();
  window.removeEventListener('keydown', onKeydown);
});
</script>

<template>
  <div
    ref="guideScope"
    class="feed-page"
    :class="{ 'feed-page--left': display.left }"
    :style="{ '--inspector-width': display.width + 'px' }"
    data-guide-scope="feed"
  >
    <LiveFeedPanel
      v-model:display="display"
      class="feed-page__stream"
      :events="feedEvents"
      :provider-name="providerId ? providerName || providerId : undefined"
      :selected-event-id="selectedEventId"
      :inspector-open="inspectorOpen"
      @select="selectFromFeed"
      @open-viewer="openViewerFromFeed"
      @toggle-inspector="toggleInspector"
    />
    <FeedInspector
      v-if="inspectorOpen"
      v-model:tab="tab"
      class="feed-page__inspector"
      :event="selectedEvent"
      :profile-back="profileBack"
      :viewer="viewer"
      :messages="viewerMessages"
      :top-viewers="external ? [] : topViewers"
      :like-leaders="external ? [] : likeLeaders"
      :top-ranking="external ? null : topRanking"
      :likes-ranking="external ? null : likesRanking"
      :leaderboard="feedLeaderboard"
      :images="imagesEnabled"
      @close="closeInspector"
      @back="backFromProfile"
      @open-viewer="openViewerFromInspector"
      @select-event="selectFromInspector"
    />
  </div>
</template>
