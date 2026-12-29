import { V1_LIVE_KIND } from './migrations/v1/events.ts';

/** Event kinds and trigger types used by the live feed and automations. */
export const EVENT_KIND = {
  ...V1_LIVE_KIND,
  liveRoomNotice: 'live.room_notice',
  liveChat: 'live.chat',
  liveQuestion: 'live.question',
  liveGift: 'live.gift',
  liveLike: 'live.like',
  liveShare: 'live.share',
  liveFollow: 'live.follow',
  liveSubscription: 'live.subscription',
  hotkeyPressed: 'hotkey.pressed',
} as const;
export type EventKind = (typeof EVENT_KIND)[keyof typeof EVENT_KIND];
