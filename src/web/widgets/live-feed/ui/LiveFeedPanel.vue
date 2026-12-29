<script setup lang="ts">
import { useHostedWorkspace } from '@/shared/model/hosted-workspace.ts';
import { AdaptiveHeader, Badge } from '@remakelive/ui';
import { storeToRefs } from 'pinia';
import { computed, markRaw, nextTick, onActivated, ref, shallowRef, toRef, useTemplateRef, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { RouterLink } from 'vue-router';
import { eventFilters, filterEvents, windowEvents } from '@/entities/live-event/lib/event-filter.ts';
import { useFeedMotion } from '@/entities/live-event/lib/feed-motion.ts';
import { filterIcon } from '@/entities/live-event/lib/event-type-icon.ts';
import { useConnectionStore } from '@/entities/connection/model/connection-store.ts';
import { useLiveFeedStore } from '@/entities/live-event/model/live-feed-store.ts';
import EventRow from '@/entities/live-event/ui/EventRow.vue';
import EventCard from '@/entities/live-event/ui/EventCard.vue';
import FeedDisplaySettings from './FeedDisplay.vue';
import { feedDisplayDefaults, type FeedDisplay } from '@/shared/lib/view-state.ts';
import LiveFeedStage from './LiveFeedStage.vue';
import type { EventViewEmits } from '@/entities/live-event/model/use-event-display.ts';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import BaseIconButton from '@/shared/ui/button/BaseIconButton.vue';
import BaseComboBox from '@/shared/ui/combo-box/BaseComboBox.vue';
import BaseEmptyState from '@/shared/ui/empty-state/BaseEmptyState.vue';
import IconChat from '@/shared/ui/icon/icons/IconChat.vue';
import IconChevronDown from '@/shared/ui/icon/icons/IconChevronDown.vue';
import IconChevronLeft from '@/shared/ui/icon/icons/IconChevronLeft.vue';
import IconLayers from '@/shared/ui/icon/icons/IconLayers.vue';
import IconMoreVertical from '@/shared/ui/icon/icons/IconMoreVertical.vue';
import IconPause from '@/shared/ui/icon/icons/IconPause.vue';
import IconPlay from '@/shared/ui/icon/icons/IconPlay.vue';
import IconPopout from '@/shared/ui/icon/icons/IconPopout.vue';
import IconRows from '@/shared/ui/icon/icons/IconRows.vue';
import IconSearch from '@/shared/ui/icon/icons/IconSearch.vue';
import IconTrash from '@/shared/ui/icon/icons/IconTrash.vue';
import IconUsers from '@/shared/ui/icon/icons/IconUsers.vue';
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
  phone?: boolean;
}>();

const display = defineModel<FeedDisplay>('display', { default: () => ({ ...feedDisplayDefaults }) });
const emit = defineEmits<{
  select: EventViewEmits['select'];
  'open-viewer': EventViewEmits['open-viewer'];
  'toggle-inspector': [trigger: EventTarget | null];
}>();

const { t } = useI18n();
const store = useLiveFeedStore();
onActivated(() => store.restoreScrollPosition());
const connection = useConnectionStore();
const { filter, searchQuery, autoScroll, unreadCount, renderLimit, imagesEnabled, liveViewers } = storeToRefs(store);
const { status } = storeToRefs(connection);
const { row: rowMotion } = useFeedMotion(toRef(() => props.events));
const hosted = useHostedWorkspace();
const panelTitle = computed(() => {
  if (hosted?.platform.value === 'kick' && hosted.connected.value) return hosted.copy.value.kickConnected;
  if (props.providerName) return `${t('feed.title')} · ${props.providerName}`;
  return status.value === 'connected' ? t('feed.liveTitle', { count: liveViewers.value }) : t('feed.title');
});
const heading = computed(() => props.phone && props.providerName ? props.providerName : panelTitle.value);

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
const phoneControls = ref<'tools' | 'search' | null>(null);
const header = useTemplateRef<{ $el: HTMLElement }>('header');
let phoneTrigger: HTMLElement | undefined;

function showPhoneControls(section: typeof phoneControls.value) {
  if (!props.phone || phoneControls.value === section) return false;
  void store.preserveLayoutAnchor();
  phoneControls.value = section;
  return true;
}
defineExpose({ showPhoneControls });
watch(() => props.phone, (phone) => {
  if (phone && document.activeElement?.closest('.live-feed__search')) showPhoneControls('search');
});

function togglePhoneControls(section: 'tools' | 'search', event: MouseEvent) {
  if (!(event.currentTarget instanceof HTMLElement)) return;
  phoneTrigger = event.currentTarget;
  const next = phoneControls.value === section ? null : section;
  showPhoneControls(next);
  if (next) {
    const selector = next === 'search' ? '.live-feed__search input' : '.live-feed__tools button';
    void nextTick(() => header.value?.$el.querySelector<HTMLElement>(selector)?.focus());
  }
}

function closePhoneControls(event: KeyboardEvent) {
  if (event.defaultPrevented || !showPhoneControls(null)) return;
  event.preventDefault();
  phoneTrigger?.focus({ preventScroll: true });
}

const filtered = computed(() => filterEvents(props.events, filter.value, searchQuery.value));
const rendered = computed(() =>
  windowEvents(filtered.value, {
    autoScroll: autoScroll.value,
    filter: filter.value,
    query: searchQuery.value,
    limit: renderLimit.value,
  }),
);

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
  else if (action.id === 'inspector') emit('toggle-inspector', menuAnchor.value);
}
</script>

<template>
  <AdaptiveHeader ref="header" class="feed-header" :class="{ 'feed-header--phone': phone, 'feed-header--phone-provider': phone && providerName }"
    :data-phone-controls="phone ? phoneControls : undefined"
    groups=".base-panel__header" @keydown.esc="closePhoneControls">
    <BasePanel
      class="live-feed"
      header-layout="inline"
      :title="heading"
      flush
    >
      <template #actions>
        <RouterLink v-if="phone && providerName" v-slot="{ navigate }" :to="{ name: 'feed' }" custom>
          <BaseIconButton class="live-feed__provider-back" :label="t('providers.allFeeds')" size="sm" @click="navigate">
            <IconChevronLeft />
          </BaseIconButton>
        </RouterLink>
        <div class="live-feed__tools">
          <div class="live-feed__views">
            <FeedDisplaySettings v-model="display" />
            <RouterLink v-if="!phone && providerName" v-slot="{ navigate }" :to="{ name: 'feed' }" custom>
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
            <BaseIconButton v-if="phone && !providerName" :label="t('feed.clear')" size="sm" @click="store.resetEvents()">
              <IconTrash />
            </BaseIconButton>
          </div>
          <BaseComboBox
            v-model="activeFilter"
            class="live-feed__filter"
            data-test="feed-filter-select"
            data-guide="feed-filters"
            :options="filterOptions"
            :aria-label="t('feed.filterLabel')"
          />
        </div>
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
        <div v-if="phone && ((filter !== 'all' && phoneControls !== 'tools') || (query.trim() && phoneControls !== 'search'))"
          class="live-feed__mobile-selection" aria-live="polite">
          <span v-if="filter !== 'all' && phoneControls !== 'tools'">{{ t(`feed.filters.${filter}`) }}</span>
          <span v-if="query.trim() && phoneControls !== 'search'">“{{ query }}”</span>
        </div>
        <div
          class="live-feed__controls"
          data-guide="feed-controls"
        >
          <BaseIconButton v-if="phone" class="live-feed__phone-tool" :class="{ 'live-feed__phone-tool--active': query }"
            :label="t('feed.search')" :aria-description="query || undefined" :aria-expanded="phoneControls === 'search'" size="sm"
            @click="togglePhoneControls('search', $event)">
            <IconSearch />
          </BaseIconButton>
          <BaseIconButton
            class="live-feed__pause"
            :label="autoScroll ? t('feed.pause') : t('feed.resume')"
            size="sm"
            :pressed="autoScroll"
            @click="store.handleToggleAutoScroll()"
          >
            <IconPause v-if="autoScroll" />
            <IconPlay v-else />
          </BaseIconButton>
          <BaseIconButton
            v-if="!phone && !providerName"
            class="live-feed__secondary"
            :label="t('feed.clear')"
            size="sm"
            @click="store.resetEvents()"
          >
            <IconTrash />
          </BaseIconButton>
          <BaseIconButton
            class="live-feed__secondary"
            :label="phone ? t('settingsLayout.workspace.audience') : inspectorOpen ? t('feed.inspector.hide') : t('feed.inspector.show')"
            size="sm"
            :pressed="inspectorOpen"
            data-guide="feed-inspector-toggle"
            @click="emit('toggle-inspector', $event.currentTarget)"
          >
            <IconUsers v-if="phone" />
            <IconPopout v-else />
          </BaseIconButton>
          <BaseIconButton
            v-if="phone"
            class="live-feed__phone-tool"
            :class="{ 'live-feed__phone-tool--active': filter !== 'all' }"
            data-guide="feed-more"
            :aria-expanded="phoneControls === 'tools'"
            :aria-description="filter === 'all' ? undefined : t(`feed.filters.${filter}`)"
            :label="t('feed.moreActions')"
            size="sm"
            @click="togglePhoneControls('tools', $event)"
          >
            <IconMoreVertical />
          </BaseIconButton>
          <BaseIconButton
            v-else
            class="live-feed__more"
            data-guide="feed-more"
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
        :ref="(element) => store.setStreamContainerRef(element as Element | null)"
        class="live-feed__stream"
        :class="{
          'feed-inline': display.inline, 'feed-compact': display.compact,
          'feed-dividers': display.dividers, 'feed-icons': display.icons, 'feed-times': display.timestamps,
        }"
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
          :display="display"
          :phone="phone"
          @select="(event, trigger) => emit('select', event, trigger)"
          @open-viewer="(viewer, trigger) => emit('open-viewer', viewer, trigger)"
        />
        <div
          v-else
          role="list"
        >
          <component
            :is="phone ? EventCard : EventRow"
            v-for="event in rendered.visible"
            :key="event.id"
            :event="event"
            :images="imagesEnabled"
            :selected="event.id === selectedEventId"
            :motion="rowMotion"
            v-bind="phone ? { phone, display } : {}"
            @select="(entry, trigger) => emit('select', entry, trigger)"
            @open-viewer="(viewer, trigger) => emit('open-viewer', viewer, trigger)"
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
