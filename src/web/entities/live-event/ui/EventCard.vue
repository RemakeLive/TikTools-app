<script setup lang="ts">
import { computed } from 'vue';
import { EventCard } from '@remakelive/ui';
import type { FeedDisplay } from '@/shared/lib/view-state.ts';
import { eventTypeIcon } from '../lib/event-type-icon.ts';
import EventRoleBadges from './EventRoleBadges.vue';
import { eventViewDefaults, useEventDisplay, type EventViewEmits, type EventViewProps } from '../model/use-event-display.ts';
import ViewerAvatar from '@/entities/viewer/ui/ViewerAvatar.vue';
import ChatRichText from './ChatRichText.vue';

const props = withDefaults(defineProps<EventViewProps & { display?: FeedDisplay; phone?: boolean }>(), eventViewDefaults);
const emit = defineEmits<{ select: EventViewEmits['select']; 'open-viewer': EventViewEmits['open-viewer'] }>();

const { handle, name, text, rich, time, authorDescription, messageLabel, messageDescription, giftImage, markGiftImageFailed, openViewer } = useEventDisplay(
  props,
  (viewer, trigger) => emit('open-viewer', viewer, trigger),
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
    :author-description="authorDescription"
    :message-label="messageLabel"
    :message-description="messageDescription"
    :selected="selected"
    :tone="tone"
    :time="time"
    neutral
    :transcript="phone"
    :inline="display?.inline"
    :compact="display?.compact"
    :dividers="display?.dividers"
    :always-time="display?.timestamps"
    :datetime="new Date(event.receivedAt).toISOString()"
    @open-author="openViewer"
    @select="emit('select', event, $event)"
  >
    <template v-if="display?.icons !== false" #event-icon>
      <span class="feed-event-icon" aria-hidden="true">
        <component :is="eventTypeIcon(event)" :size="14" />
      </span>
    </template>
    <template #avatar>
      <ViewerAvatar
        :handle="handle"
        :src="images ? event.avatarUrl : undefined"
        :size="phone ? 30 : 22"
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
