<script setup lang="ts">
import { computed } from 'vue';
import { Badge, EventCard } from '@remakelive/ui';
import type { ViewerIdentity } from '@/entities/viewer/lib/viewer-profile.ts';
import type { DisplayEvent } from '@/types.ts';
import { eventViewDefaults, useEventDisplay, type EventViewProps } from '../model/use-event-display.ts';
import ViewerAvatar from '@/entities/viewer/ui/ViewerAvatar.vue';
import ChatRichText from './ChatRichText.vue';

const props = withDefaults(defineProps<EventViewProps>(), eventViewDefaults);
const emit = defineEmits<{
  select: [event: DisplayEvent];
  'open-viewer': [viewer: ViewerIdentity];
}>();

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
    :time="time"
    :datetime="new Date(event.receivedAt).toISOString()"
    @open-author="openViewer"
    @select="emit('select', event)"
  >
    <template #avatar>
      <ViewerAvatar
        :handle="handle"
        :src="images ? event.avatarUrl : undefined"
        :size="22"
      />
    </template>
    <template #author-badges>
      <Badge
        v-if="event.isModerator"
        class="event-role-badge event-role-badge--moderator"
        :title="t('feed.roles.moderator')"
        :aria-label="t('feed.roles.moderator')"
      >{{ t('feed.roles.moderatorShort') }}</Badge>
      <Badge
        v-if="event.isSubscriber"
        class="event-role-badge event-role-badge--subscriber"
        :title="t('feed.roles.subscriber')"
        :aria-label="t('feed.roles.subscriber')"
      >{{ t('feed.roles.subscriberShort') }}</Badge>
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
