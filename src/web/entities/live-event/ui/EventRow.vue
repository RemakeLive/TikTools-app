<script setup lang="ts">
import { eventTypeIcon } from '../lib/event-type-icon.ts';
import EventRoleBadges from './EventRoleBadges.vue';
import { eventViewDefaults, useEventDisplay, type EventViewEmits, type EventViewProps } from '../model/use-event-display.ts';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import ViewerAvatar from '@/entities/viewer/ui/ViewerAvatar.vue';
import ChatRichText from './ChatRichText.vue';

const props = withDefaults(defineProps<EventViewProps>(), eventViewDefaults);
const emit = defineEmits<{ select: EventViewEmits['select']; 'open-viewer': EventViewEmits['open-viewer'] }>();

const { handle, name, text, rich, time, authorDescription, messageLabel, messageDescription, giftImage, markGiftImageFailed, openViewer } = useEventDisplay(
  props,
  (viewer, trigger) => emit('open-viewer', viewer, trigger),
);
</script>

<template>
  <div
    v-motion="motion"
    class="event-row"
    :class="[`event-row--${event.kind}`, { 'event-row--selected': selected }]"
    :data-event-id="event.id"
    role="listitem"
    :aria-current="selected || undefined"
  >
    <BaseButton
      class="event-row__author"
      variant="ghost"
      size="sm"
      :title="`@${handle}`"
      :aria-label="name"
      :aria-description="authorDescription"
      @click="openViewer($event.currentTarget)"
    >
      <span class="feed-event-icon" aria-hidden="true">
        <component :is="eventTypeIcon(event)" :size="14" />
      </span>
      <ViewerAvatar
        :handle="handle"
        :src="images ? event.avatarUrl : undefined"
        :size="20"
      />
      <span class="event-row__name">{{ name }}</span>
      <EventRoleBadges :event="event" />
    </BaseButton>
    <BaseButton
      class="event-row__content"
      variant="ghost"
      size="sm"
      :title="text"
      :aria-label="messageLabel"
      :aria-description="messageDescription"
      @click="emit('select', event, $event.currentTarget)"
    >
      <img
        v-if="giftImage"
        class="event-row__gift"
        :src="giftImage"
        :alt="event.giftDetails?.name"
        decoding="async"
        referrerpolicy="no-referrer"
        @error="markGiftImageFailed"
      >
      <span
        v-else-if="event.kind === 'gift'"
        class="event-row__gift"
        role="img"
        :aria-label="event.giftDetails?.name || 'Gift'"
      >🎁</span>
      <span class="event-row__text">
        <ChatRichText
          v-if="rich"
          :text="text"
          :emotes="event.emotes"
          :images="images"
        />
        <template v-else>{{ text }}</template>
      </span>
    </BaseButton>
    <time
      class="event-row__time"
      :datetime="new Date(event.receivedAt).toISOString()"
    >{{ time }}</time>
  </div>
</template>
