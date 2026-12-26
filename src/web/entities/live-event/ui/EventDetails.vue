<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import ViewerAvatar from '@/entities/viewer/ui/ViewerAvatar.vue';
import type { ViewerIdentity } from '@/entities/viewer/lib/viewer-profile.ts';
import { formatCount } from '@/shared/lib/intl.ts';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import type { DisplayEvent } from '@/types.ts';
import { cleanHandle, displayName, eventText, formatEventStamp, hasRichText } from '../lib/event-text.ts';
import { IconGift, IconCoins, IconTrophy, IconHeart, IconDiamond, IconChart } from '@remakelive/ui/icons';
import { eventTypeIcon } from '../lib/event-type-icon.ts';
import ChatRichText from './ChatRichText.vue';

const props = withDefaults(
  defineProps<{
    event: DisplayEvent;
    images?: boolean;
  }>(),
  { images: true },
);

const emit = defineEmits<{ 'open-viewer': [viewer: ViewerIdentity] }>();
const { t, locale } = useI18n();

const handle = computed(() => cleanHandle(props.event.author));
const name = computed(() => displayName(handle.value, props.event.nickname));
const text = computed(() => eventText(props.event, t));
const rich = computed(() => hasRichText(props.event, text.value));

const metrics = computed(() => {
  const event = props.event;
  const entries = [
    { key: 'giftCount', icon: IconGift, value: event.giftDetails?.count },
    { key: 'giftDiamonds', icon: IconDiamond, value: event.giftDetails?.diamonds },
    { key: 'likeCount', icon: IconHeart, value: event.likeCount },
    { key: 'likeUserTotal', icon: IconChart, value: event.likeUserTotal },
    { key: 'points', icon: IconCoins, value: event.pointsDelta },
    { key: 'level', icon: IconTrophy, value: event.level },
  ];
  return entries.flatMap(({ key, icon, value }) =>
    typeof value === 'number' && Number.isFinite(value)
      ? [{ key, icon, content: (key === 'points' && value > 0 ? '+' : '') + formatCount(value, locale.value) }]
      : []);
});
const rows = computed(() => {
  const event = props.event;
  const entries: Array<[string, string]> = [];
  entries.push(['time', formatEventStamp(event.receivedAt, locale.value)]);
  if (event.msgId) entries.push(['messageId', event.msgId]);
  const raw = event.text || text.value;
  if (rich.value || (raw && (raw !== text.value || event.giftDetails?.name) && raw !== event.giftDetails?.name)) entries.push(['rawComment', raw]);
  const details = entries.map(([key, content]) => ({ key, label: t(`feed.details.${key}`), content }));
  const params = event.i18nParams;
  if (event.i18nKey === 'platformGiftSent' && params?.amount !== undefined) {
    details.unshift({ key: 'amount', label: t('points.adjust.amount'), content: [params.amount, params.unit].join(' ').trim() });
  }
  return details;
});

function openViewer(): void {
  emit('open-viewer', { uniqueId: handle.value, nickname: props.event.nickname, avatarUrl: props.event.avatarUrl });
}
</script>

<template>
  <div class="event-details">
    <div class="event-details__identity">
      <ViewerAvatar
        :handle="handle"
        :src="images ? event.avatarUrl : undefined"
        :size="36"
      />
      <span class="event-details__names">
        <strong>{{ name }}</strong>
        <span class="event-details__handle">@{{ handle }}</span>
      </span>
      <BaseButton size="sm" data-guide="feed-inspector-open-profile" @click="openViewer">
        {{ t('feed.inspector.profile') }}
      </BaseButton>
    </div>
    <div class="event-details__summary">
      <component :is="eventTypeIcon(event)" :size="16" />
      <span>{{ t(`feed.kinds.${event.kind}`) }}</span>
      <strong v-if="event.giftDetails?.name">{{ event.giftDetails.name }}</strong>
    </div>
    <p v-if="text && !event.giftDetails?.name" class="event-details__text">
      <ChatRichText
        v-if="rich"
        :text="text"
        :emotes="event.emotes"
        :images="images"
      />
      <template v-else>
        {{ text }}
      </template>
    </p>
    <dl v-if="metrics.length" class="event-details__metrics">
      <div v-for="metric in metrics" :key="metric.key">
        <dt><component :is="metric.icon" :size="14" />{{ t(`feed.details.${metric.key}`) }}</dt>
        <dd>{{ metric.content }}</dd>
      </div>
    </dl>
    <dl class="event-details__rows">
      <div
        v-for="row in rows"
        :key="row.key"
        class="event-details__row"
      >
        <dt>{{ row.label }}</dt>
        <dd :title="row.content">
          {{ row.content }}
        </dd>
      </div>
    </dl>
  </div>
</template>
