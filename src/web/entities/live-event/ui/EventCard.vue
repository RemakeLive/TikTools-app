<script setup lang="ts">
import { computed } from 'vue';
import { eventTypeIcon } from '../lib/event-type-icon.ts';
import { EventCard } from '@remakelive/ui';
import EventRoleBadges from './EventRoleBadges.vue';
import { eventViewDefaults, useEventDisplay, type EventViewEmits, type EventViewProps } from '../model/use-event-display.ts';
import ViewerAvatar from '@/entities/viewer/ui/ViewerAvatar.vue';
import ChatRichText from './ChatRichText.vue';

const props = withDefaults(defineProps<EventViewProps>(), eventViewDefaults);
const emit = defineEmits<EventViewEmits>();

const { t, handle, name, text, rich, time, giftImage, markGiftImageFailed, openViewer } = useEventDisplay(
  props,
  (viewer) => emit('open-viewer', viewer),
);
const tone = computed(() => {
  const kind = props.event.kind;
  return kind === 'chat' || kind === 'gift' || kind === 'like' || kind === 'social' ? kind : 'neutral';
});
</script>

<template>
  <EventCard
    v-motion="motion"
    :class="`event-card--${event.kind}`"
    :data-event-id="event.id"
    :author="name"
    :author-label="t('feed.openProfile', { viewer: `@${handle}` })"
    :message-label="t('feed.openDetails', { viewer: name })"
    :selected="selected"
    :tone="tone"
    neutral
    :inline="presentation?.inline"
    :compact="presentation?.compact"
    :dividers="presentation?.dividers"
    :always-time="presentation?.alwaysTime ?? true"
    :time="time"
    :datetime="new Date(event.receivedAt).toISOString()"
    @open-author="openViewer"
    @select="emit('select', event)"
  >
    <template v-if="presentation?.icons !== false" #event-icon><component :is="eventTypeIcon(event)" class="feed-event-icon" :size="14" aria-hidden="true" /></template>
    <template #avatar>
      <ViewerAvatar
        :handle="handle"
        :src="images ? event.avatarUrl : undefined"
        :size="22"
      />
    </template>
    <template #author-badges>
      <EventRoleBadges :event="event" />
    </template>
    <template #message>
      <ChatRichText
        v-if="rich"
        :text="text"
        :emotes="event.emotes"
        :images="images"
      />
      <span v-else>{{ text }}</span>
    </template>
    <template v-if="event.kind === 'gift'" #accessory>
      <img
        v-if="giftImage"
        class="event-card__gift"
        :src="giftImage"
        :alt="event.giftDetails?.name"
        decoding="async"
        referrerpolicy="no-referrer"
        @error="markGiftImageFailed"
      >
      <span
        v-else
        class="event-card__gift"
        role="img"
        :aria-label="event.giftDetails?.name || 'Gift'"
      >🎁</span>
    </template>
  </EventCard>
</template>
