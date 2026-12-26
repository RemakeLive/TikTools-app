<script setup lang="ts">
import { eventTypeIcon } from '../lib/event-type-icon.ts';
import EventRoleBadges from './EventRoleBadges.vue';
import { eventViewDefaults, useEventDisplay, type EventViewEmits, type EventViewProps } from '../model/use-event-display.ts';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import ViewerAvatar from '@/entities/viewer/ui/ViewerAvatar.vue';
import ChatRichText from './ChatRichText.vue';

const props = withDefaults(defineProps<EventViewProps>(), eventViewDefaults);
const emit = defineEmits<EventViewEmits>();

const { t, handle, name, text, rich, time, giftImage, markGiftImageFailed, openViewer } = useEventDisplay(
  props,
  (viewer) => emit('open-viewer', viewer),
);
</script>

<template>
  <div
    v-motion="motion"
    class="event-row"
    :class="[`event-row--${event.kind}`, { 'event-row--selected': selected, 'event-row--stacked': presentation && !presentation.inline, 'event-row--compact': presentation?.compact, 'event-row--dividers': presentation?.dividers, 'event-row--always-time': presentation?.alwaysTime ?? true }]"
    :data-event-id="event.id"
    role="listitem"
    :aria-current="selected || undefined"
  >
    <BaseButton
      class="event-row__author"
      variant="ghost"
      size="sm"
      :title="`@${handle}`"
      :aria-label="t('feed.openProfile', { viewer: `@${handle}` })"
      @click="openViewer"
    >
      <component v-if="presentation?.icons !== false" :is="eventTypeIcon(event)" class="feed-event-icon" :size="14" aria-hidden="true" />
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
      :aria-label="t('feed.openDetails', { viewer: name })"
      @click="emit('select', event)"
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
