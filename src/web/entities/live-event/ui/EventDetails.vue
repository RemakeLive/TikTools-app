<script setup lang="ts">
import { computed, type Component } from 'vue';
import { DetailMetrics } from '@remakelive/ui';
import IconGift from '@/shared/ui/icon/icons/IconGift.vue';
import IconDiamond from '@/shared/ui/icon/icons/IconDiamond.vue';
import IconCoins from '@/shared/ui/icon/icons/IconCoins.vue';
import IconUser from '@/shared/ui/icon/icons/IconUser.vue';
import IconHeart from '@/shared/ui/icon/icons/IconHeart.vue';
import IconClock from '@/shared/ui/icon/icons/IconClock.vue';
import IconChevronRight from '@/shared/ui/icon/icons/IconChevronRight.vue';
import { eventTypeIcon } from '../lib/event-type-icon.ts';
import { useI18n } from 'vue-i18n';
import ViewerAvatar from '@/entities/viewer/ui/ViewerAvatar.vue';
import type { ViewerIdentity } from '@/entities/viewer/lib/viewer-profile.ts';
import { formatCount } from '@/shared/lib/intl.ts';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import type { DisplayEvent } from '@/types.ts';
import { cleanHandle, displayName, eventText, formatEventStamp, hasRichText } from '../lib/event-text.ts';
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

const primaryLabel = computed(() => props.event.kind === 'gift' ? t('feed.details.giftName') : t('feed.details.kind'));
const showText = computed(() => props.event.kind !== 'gift' || !props.event.giftDetails?.name || props.event.i18nKey !== 'giftSent' || props.event.giftDetails?.count == null || props.event.giftDetails?.diamonds == null);
const rawComment = computed(() => {
  const raw = props.event.text || text.value;
  const gift = props.event.giftDetails;
  // The host always includes this fallback alongside equivalent structured fields.
  if (!showText.value && raw === `sent ${gift?.count}× ${gift?.name} (${gift?.diamonds})`) return '';
  return rich.value || (raw && (raw !== text.value || !showText.value) && raw !== gift?.name) ? raw : '';
});
const primaryValue = computed(() => props.event.kind === 'gift' ? props.event.giftDetails?.name : undefined);
const metrics = computed(() => {
  const event = props.event;
  const items: Array<{ id: string; label: string; value: string; icon: Component }> = [];
  const add = (id: string, value: number | undefined, icon: Component, positive = false, required = false) => {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      if (required) items.push({ id, label: t(`feed.details.${id}`), value: t('feed.details.unavailable'), icon });
      return;
    }
    items.push({ id, label: t(`feed.details.${id}`), value: (positive && value > 0 ? '+' : '') + formatCount(value, locale.value), icon });
  };
  if (event.kind === 'gift') {
    add('giftCount', event.giftDetails?.count, IconGift, false, true);
    if (event.i18nKey !== 'platformGiftSent') add('giftDiamonds', event.giftDetails?.diamonds, IconDiamond, false, true);
  }
  if (event.kind === 'like') {
    add('likeCount', event.likeCount, IconHeart);
    add('likeUserTotal', event.likeUserTotal, IconHeart);
  }
  add('points', event.pointsDelta, IconCoins, true);
  add('level', event.level, IconUser);
  return items;
});
const metadata = computed(() => [
  ...(props.event.i18nKey === 'platformGiftSent' && props.event.i18nParams?.amount !== undefined ? [{ key: 'amount', label: t('points.adjust.amount'), content: [props.event.i18nParams.amount, props.event.i18nParams.unit].join(' ').trim(), icon: undefined }] : []),
  { key: 'time', label: t('feed.details.time'), content: formatEventStamp(props.event.receivedAt, locale.value), icon: IconClock },
  ...(props.event.msgId ? [{ key: 'messageId', label: t('feed.details.messageId'), content: props.event.msgId, icon: undefined }] : []),
]);

function openViewer(): void {
  emit('open-viewer', { uniqueId: handle.value, nickname: props.event.nickname, avatarUrl: props.event.avatarUrl });
}
</script>

<template>
  <div class="event-details">
    <div class="event-details__identity">
      <ViewerAvatar :handle="handle" :src="images ? event.avatarUrl : undefined" :size="32" />
      <span class="event-details__names">
        <strong>{{ name }}</strong>
        <span class="event-details__handle">@{{ handle }}</span>
      </span>
      <BaseButton class="event-details__profile" size="sm" variant="ghost" data-guide="feed-inspector-open-profile" @click="openViewer">
        {{ t('feed.inspector.profile') }}<IconChevronRight :size="14" />
      </BaseButton>
    </div>
    <div class="event-details__primary">
      <span><component :is="event.kind === 'gift' ? IconGift : eventTypeIcon(event)" :size="14" aria-hidden="true" />{{ primaryLabel }}</span>
      <strong v-if="primaryValue">{{ primaryValue }}</strong>
      <strong v-else>{{ t(`feed.kinds.${event.kind}`) }}</strong>
    </div>
    <p v-if="showText" class="event-details__text">
      <ChatRichText v-if="rich" :text="text" :emotes="event.emotes" :images="images" />
      <template v-else>{{ text }}</template>
    </p>
    <DetailMetrics :items="metrics" />
    <dl class="event-details__rows">
      <div v-for="row in metadata" :key="row.key" class="event-details__row">
        <dt><component :is="row.icon" v-if="row.icon" :size="12" aria-hidden="true" />{{ row.label }}</dt>
        <dd :title="row.content">{{ row.content }}</dd>
      </div>
      <div v-if="rawComment" class="event-details__row event-details__row--full"><dt>{{ t('feed.details.rawComment') }}</dt><dd>{{ rawComment }}</dd></div>
    </dl>
  </div>
</template>
