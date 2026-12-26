<script setup lang="ts">
import { AdaptiveHeader, Badge, Popover, SettingsRow, Switch } from '@remakelive/ui';
import { storeToRefs } from 'pinia';
import { computed, markRaw, nextTick, onActivated, ref, shallowRef, toRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { RouterLink } from 'vue-router';
import { eventFilters, filterEvents, windowEvents } from '@/entities/live-event/lib/event-filter.ts';
import { useFeedMotion } from '@/entities/live-event/lib/feed-motion.ts';
import { filterIcon } from '@/entities/live-event/lib/event-type-icon.ts';
import { useConnectionStore } from '@/entities/connection/model/connection-store.ts';
import { useLiveFeedStore } from '@/entities/live-event/model/live-feed-store.ts';
import EventRow from '@/entities/live-event/ui/EventRow.vue';
import LiveFeedStage from './LiveFeedStage.vue';
import type { ViewerIdentity } from '@/entities/viewer/lib/viewer-profile.ts';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import BaseIconButton from '@/shared/ui/button/BaseIconButton.vue';
import BaseComboBox from '@/shared/ui/combo-box/BaseComboBox.vue';
import BaseEmptyState from '@/shared/ui/empty-state/BaseEmptyState.vue';
import IconChat from '@/shared/ui/icon/icons/IconChat.vue';
import IconChevronDown from '@/shared/ui/icon/icons/IconChevronDown.vue';
import IconChevronLeft from '@/shared/ui/icon/icons/IconChevronLeft.vue';
import IconGear from '@/shared/ui/icon/icons/IconGear.vue';
import { loadViewState, saveViewState, type FeedPresentationState } from '@/shared/lib/view-state.ts';
import IconLayers from '@/shared/ui/icon/icons/IconLayers.vue';
import IconMoreVertical from '@/shared/ui/icon/icons/IconMoreVertical.vue';
import IconPause from '@/shared/ui/icon/icons/IconPause.vue';
import IconPlay from '@/shared/ui/icon/icons/IconPlay.vue';
import IconPopout from '@/shared/ui/icon/icons/IconPopout.vue';
import IconRows from '@/shared/ui/icon/icons/IconRows.vue';
import IconSearch from '@/shared/ui/icon/icons/IconSearch.vue';
import IconTrash from '@/shared/ui/icon/icons/IconTrash.vue';
import BaseMenu from '@/shared/ui/menu/BaseMenu.vue';
import type { MenuAction, MenuEntry } from '@/shared/ui/menu/menu-types.ts';
import BasePanel from '@/shared/ui/panel/BasePanel.vue';
import BaseTextField from '@/shared/ui/text-field/BaseTextField.vue';
import { vTooltip } from '@/shared/ui/tooltip/v-tooltip.ts';
import type { DisplayEvent, EventFilter } from '@/types.ts';

const props = defineProps<{
  events: readonly DisplayEvent[];
  providerName?: string;
  selectedEventId: number | null;
  inspectorOpen: boolean;
}>();

const emit = defineEmits<{
  select: [event: DisplayEvent];
  'open-viewer': [viewer: ViewerIdentity];
  'toggle-inspector': [];
}>();

const { t } = useI18n();
const store = useLiveFeedStore();
onActivated(() => store.restoreScrollPosition());
const connection = useConnectionStore();
const { filter, searchQuery, autoScroll, unreadCount, renderLimit, imagesEnabled, liveViewers } = storeToRefs(store);
const { status } = storeToRefs(connection);
const { row: rowMotion } = useFeedMotion(toRef(() => props.events));
const panelTitle = computed(() => {
  if (props.providerName) return `${t('feed.title')} · ${props.providerName}`;
  return status.value === 'connected' ? t('feed.liveTitle', { count: liveViewers.value }) : t('feed.title');
});

type ViewMode = 'stage' | 'list';
const view = ref<ViewMode>('stage');
// The label names the destination, so a click is unambiguous without relying on the icon.
const viewLabel = computed(() => view.value === 'stage' ? t('feed.stage.switchToList') : t('feed.stage.switchToFeed'));
const viewIcon = computed(() => view.value === 'stage' ? IconRows : IconLayers);
function toggleView(): void {
  view.value = view.value === 'stage' ? 'list' : 'stage';
  if (autoScroll.value) store.scrollToBottom();
}

const filterOptions = computed(() => eventFilters.map((value) => ({ value, label: t(`feed.filters.${value}`), icon: filterIcon(value) })));
const activeFilter = computed<EventFilter>({ get: () => filter.value, set: (value) => store.setFilter(value) });
const query = computed({ get: () => searchQuery.value, set: (value: string) => store.setSearchQuery(value) });

const filtered = computed(() => filterEvents(props.events, filter.value, searchQuery.value));
const rendered = computed(() =>
  windowEvents(filtered.value, {
    autoScroll: autoScroll.value,
    filter: filter.value,
    query: searchQuery.value,
    limit: renderLimit.value,
  }),
);

const presentation = ref<Required<FeedPresentationState>>({
  inline: false, compact: true, dividers: true, icons: true, alwaysTime: true,
  ...loadViewState().feedPresentation,
});
const presentationKeys = ['inline', 'compact', 'dividers', 'icons', 'alwaysTime'] as const;
const scrollContainer = shallowRef<HTMLElement | null>(null);
function setStream(element: Element | null): void {
  scrollContainer.value = element instanceof HTMLElement ? element : null;
  store.setStreamContainerRef(element);
}
async function updatePresentation(key: keyof FeedPresentationState, value: boolean): Promise<void> {
  const container = scrollContainer.value;
  const top = container?.getBoundingClientRect().top ?? 0;
  const first = container && [...container.querySelectorAll<HTMLElement>('[data-event-id]')].find(row => row.getBoundingClientRect().bottom > top);
  const id = first?.dataset.eventId;
  const offset = first ? first.getBoundingClientRect().top - top : 0;
  presentation.value = { ...presentation.value, [key]: value };
  if (!document.documentElement.hasAttribute('data-demo-showcase')) saveViewState('feedPresentation', presentation.value);
  await nextTick();
  if (!container || container !== scrollContainer.value) return;
  if (autoScroll.value) store.scrollToBottom();
  else if (id !== undefined) {
    const row = [...container.querySelectorAll<HTMLElement>('[data-event-id]')].find(node => node.dataset.eventId === id);
    if (row) container.scrollTop += row.getBoundingClientRect().top - container.getBoundingClientRect().top - offset;
  }
}

const menuOpen = ref(false);
const menuAnchor = shallowRef<HTMLElement | null>(null);
const feedMenu = computed<MenuEntry[]>(() => [
  ...(!props.providerName ? [{ id: 'clear', label: t('feed.clear'), icon: IconTrash, disabled: props.events.length === 0 }] : []),
  { id: 'inspector', label: props.inspectorOpen ? t('feed.inspector.hide') : t('feed.inspector.show'), icon: IconPopout },
]);
function openMenu(event: MouseEvent): void {
  menuAnchor.value = markRaw(event.currentTarget as HTMLElement);
  menuOpen.value = true;
}
function onMenu(action: MenuAction): void {
  if (action.id === 'clear') store.resetEvents();
  else if (action.id === 'inspector') emit('toggle-inspector');
}
</script>

<template>
  <AdaptiveHeader class="feed-header" groups=".base-panel__header">
    <BasePanel
      class="live-feed"
      header-layout="inline"
      :title="panelTitle"
      flush
    >
      <template #actions>
        <div class="live-feed__views">
          <RouterLink v-if="providerName" v-slot="{ navigate }" :to="{ name: 'feed' }" custom>
            <BaseButton size="sm" :aria-label="t('providers.allFeeds')" :title="t('providers.allFeeds')" @click="navigate">
              <template #icon><IconChevronLeft /></template>
              <span class="live-feed__view-label">{{ t('providers.allFeeds') }}</span>
            </BaseButton>
          </RouterLink>
          <BaseButton
            data-test="feed-view-toggle"
            data-guide="feed-view"
            size="sm"
            :aria-label="viewLabel"
            :title="viewLabel"
            @click="toggleView"
          >
            <template #icon>
              <component :is="viewIcon" />
            </template>
            <span class="live-feed__view-label">{{ viewLabel }}</span>
          </BaseButton>
        </div>
        <BaseComboBox
          v-model="activeFilter"
          class="live-feed__filter"
          data-test="feed-filter-select"
          data-guide="feed-filters"
          :options="filterOptions"
          :aria-label="t('feed.filterLabel')"
        />
        <BaseTextField
          v-model="query"
          class="live-feed__search"
          data-guide="feed-search"
          type="search"
          size="sm"
          :placeholder="t('feed.search')"
          :aria-label="t('feed.search')"
        >
          <template #prefix>
            <IconSearch />
          </template>
        </BaseTextField>
        <div
          class="live-feed__controls"
          data-guide="feed-controls"
        >
          <BaseIconButton
            :label="autoScroll ? t('feed.pause') : t('feed.resume')"
            size="sm"
            :pressed="autoScroll"
            @click="store.handleToggleAutoScroll()"
          >
            <IconPause v-if="autoScroll" />
            <IconPlay v-else />
          </BaseIconButton>
          <BaseIconButton
            v-if="!providerName"
            class="live-feed__secondary"
            :label="t('feed.clear')"
            size="sm"
            @click="store.resetEvents()"
          >
            <IconTrash />
          </BaseIconButton>
          <BaseIconButton
            class="live-feed__secondary"
            :label="inspectorOpen ? t('feed.inspector.hide') : t('feed.inspector.show')"
            size="sm"
            :pressed="inspectorOpen"
            data-guide="feed-inspector-toggle"
            @click="emit('toggle-inspector')"
          >
            <IconPopout />
          </BaseIconButton>
          <Popover :label="t('feed.presentation.title')" icon-only>
            <template #trigger><IconGear /></template>
            <section class="feed-presentation" :aria-label="t('feed.presentation.title')">
              <h3>{{ t('feed.presentation.title') }}</h3>
              <SettingsRow v-for="key in presentationKeys" :key="key" :label="t(`feed.presentation.${key}`)" toggle>
                <Switch :model-value="presentation[key]" :aria-label="t(`feed.presentation.${key}`)" @update:model-value="updatePresentation(key, $event)" />
              </SettingsRow>
            </section>
          </Popover>
          <BaseIconButton
            class="live-feed__more"
            aria-haspopup="menu"
            :aria-expanded="menuOpen"
            :label="t('feed.moreActions')"
            size="sm"
            @click="openMenu"
          >
            <IconMoreVertical />
          </BaseIconButton>
        </div>
        <BaseMenu
          v-model:open="menuOpen"
          :items="feedMenu"
          :anchor="menuAnchor"
          @select="onMenu"
        />
      </template>

      <div
        :ref="(element) => setStream(element as Element | null)"
        class="live-feed__stream"
        data-guide="feed-stage"
        role="log"
        :aria-label="panelTitle"
      >
        <BaseEmptyState
          v-if="!filtered.length"
          :title="t('feed.empty')"
        >
          <template #icon>
            <IconChat :size="28" />
          </template>
        </BaseEmptyState>
        <LiveFeedStage
          v-else-if="view === 'stage'"
          :events="rendered.visible"
          :selected-event-id="selectedEventId"
          :images="imagesEnabled"
          :presentation="presentation"
          @select="emit('select', $event)"
          @open-viewer="emit('open-viewer', $event)"
        />
        <div
          v-else
          role="list"
        >
          <EventRow
            v-for="event in rendered.visible"
            :key="event.id"
            :event="event"
            :images="imagesEnabled"
          :presentation="presentation"
            :selected="event.id === selectedEventId"
            :motion="rowMotion"
            @select="emit('select', $event)"
            @open-viewer="emit('open-viewer', $event)"
          />
        </div>
      </div>

      <div
        v-if="!autoScroll && (providerName || unreadCount > 0)"
        class="live-feed__jump"
      >
        <BaseButton
          variant="primary"
          size="sm"
          @click="store.handleToggleAutoScroll()"
        >
          <template #icon>
            <IconChevronDown />
          </template>
          {{ providerName ? t('feed.resume') : t('feed.jump', { count: unreadCount }) }}
        </BaseButton>
      </div>

      <template #footer>
        <Badge class="live-feed__count">{{ t('feed.count', { count: filtered.length }, filtered.length) }}</Badge>
        <span
          v-if="rendered.windowed"
          v-tooltip="t('feed.windowedHint')"
          class="live-feed__hint"
        >{{ t('feed.windowed', { count: rendered.visible.length }) }}</span>
      </template>
    </BasePanel>
  </AdaptiveHeader>
</template>
