<script setup lang="ts">
import { Badge } from '@remakelive/ui';
import type { ViewerIdentity } from '@/entities/viewer/lib/viewer-profile.ts';
import type { DisplayEvent } from '@/types.ts';
import { eventViewDefaults, useEventDisplay, type EventViewProps } from '../model/use-event-display.ts';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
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
</script>

<template>
  <article
    v-motion="motion"
    class="event-card"
    :class="[`event-card--${event.kind}`, { 'event-card--selected': selected }]"
    :data-event-id="event.id"
    role="listitem"
    :aria-current="selected || undefined"
  >
    <div
      class="event-card__body"
      :class="{ 'event-card__body--gift': event.kind === 'gift' }"
    >
      <div class="event-card__head">
        <BaseButton
          class="event-card__author"
          variant="ghost"
          size="sm"
          :aria-label="t('feed.openProfile', { viewer: `@${handle}` })"
          @click="openViewer"
        >
          <ViewerAvatar
            :handle="handle"
            :src="images ? event.avatarUrl : undefined"
            :size="22"
          />
          {{ name }}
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
        </BaseButton>
        <time
          class="event-card__time"
          :datetime="new Date(event.receivedAt).toISOString()"
        >{{ time }}</time>
      </div>
      <BaseButton
        class="event-card__content"
        variant="ghost"
        size="sm"
        :aria-label="t('feed.openDetails', { viewer: name })"
        @click="emit('select', event)"
      >
        <ChatRichText
          v-if="rich"
          :text="text"
          :emotes="event.emotes"
          :images="images"
        />
        <span v-else>{{ text }}</span>
      </BaseButton>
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
        v-else-if="event.kind === 'gift'"
        class="event-card__gift"
        role="img"
        :aria-label="event.giftDetails?.name || 'Gift'"
      >🎁</span>
    </div>
  </article>
</template>
