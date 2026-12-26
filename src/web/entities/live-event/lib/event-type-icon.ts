import type { Component } from 'vue';
import { IconPlus, IconArrowUpRight, IconZap, IconWarning } from '@remakelive/ui/icons';
import IconChart from '@/shared/ui/icon/icons/IconChart.vue';
import IconChat from '@/shared/ui/icon/icons/IconChat.vue';
import IconCoins from '@/shared/ui/icon/icons/IconCoins.vue';
import IconGift from '@/shared/ui/icon/icons/IconGift.vue';
import IconHeart from '@/shared/ui/icon/icons/IconHeart.vue';
import IconImage from '@/shared/ui/icon/icons/IconImage.vue';
import IconInfo from '@/shared/ui/icon/icons/IconInfo.vue';
import IconLink from '@/shared/ui/icon/icons/IconLink.vue';
import IconMapPin from '@/shared/ui/icon/icons/IconMapPin.vue';
import IconRows from '@/shared/ui/icon/icons/IconRows.vue';
import IconSliders from '@/shared/ui/icon/icons/IconSliders.vue';
import IconTrophy from '@/shared/ui/icon/icons/IconTrophy.vue';
import IconUser from '@/shared/ui/icon/icons/IconUser.vue';
import type { DisplayEvent, EventFilter } from '@/types.ts';

/** One recognizable glyph per event type for the live-feed cards. */
export function eventTypeIcon(event: DisplayEvent): Component {
  if (event.kind === 'gift') return IconGift;
  if (event.kind === 'like') return IconHeart;
  if (event.kind === 'member') return IconUser;
  if (event.kind === 'social') return event.i18nKey === 'followedCreator' ? IconPlus : IconArrowUpRight;
  if (event.kind === 'subscribe') return IconTrophy;
  if (event.kind === 'envelope') return IconCoins;
  if (event.kind === 'control') return IconSliders;
  if (event.kind === 'question') return IconInfo;
  if (event.kind === 'room_pin') return IconMapPin;
  if (event.kind === 'room_notice') return IconWarning;
  if (event.kind === 'banner') return IconImage;
  if (event.kind === 'goal_update') return IconChart;
  if (event.kind === 'link_mic') return IconZap;
  return IconChat;
}

/** Icon for each filter option of the live feed select. */
export function filterIcon(filter: EventFilter): Component {
  switch (filter) {
    case 'all': return IconRows;
    case 'gift': return IconCoins;
    case 'like': return IconHeart;
    case 'follow': return IconPlus;
    case 'join': return IconUser;
    case 'social': return IconLink;
    default: return IconChat;
  }
}
