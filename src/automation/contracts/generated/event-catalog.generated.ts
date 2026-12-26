// THIS FILE IS GENERATED. Run bun scripts/task.ts contracts.

export const EVENT_CATALOG_VERSION = 1 as const;
export const EVENT_CATALOG = [
  {
    "id": "live.chat",
    "dataInterface": "ChatAutomationData",
    "scope": "chat",
    "legacyId": "tiktok.chat",
    "legacyDataInterface": null,
    "v1": true
  },
  {
    "id": "live.emote_chat",
    "dataInterface": "EmoteChatAutomationData",
    "scope": "user",
    "legacyId": "tiktok.emote_chat",
    "legacyDataInterface": null,
    "v1": true
  },
  {
    "id": "live.gift",
    "dataInterface": "LiveGiftAutomationData",
    "scope": "user",
    "legacyId": "tiktok.gift",
    "legacyDataInterface": "GiftAutomationData",
    "v1": true
  },
  {
    "id": "live.like",
    "dataInterface": "LikeAutomationData",
    "scope": "user",
    "legacyId": "tiktok.like",
    "legacyDataInterface": null,
    "v1": true
  },
  {
    "id": "live.follow",
    "dataInterface": "SocialAutomationData",
    "scope": "user",
    "legacyId": "tiktok.follow",
    "legacyDataInterface": null,
    "v1": true
  },
  {
    "id": "live.share",
    "dataInterface": "SocialAutomationData",
    "scope": "user",
    "legacyId": "tiktok.share",
    "legacyDataInterface": null,
    "v1": true
  },
  {
    "id": "live.repost",
    "dataInterface": "SocialAutomationData",
    "scope": "user",
    "legacyId": "tiktok.repost",
    "legacyDataInterface": null,
    "v1": true
  },
  {
    "id": "live.join",
    "dataInterface": "MemberAutomationData",
    "scope": "user",
    "legacyId": "tiktok.join",
    "legacyDataInterface": null,
    "v1": true
  },
  {
    "id": "live.social",
    "dataInterface": "SocialAutomationData",
    "scope": "user",
    "legacyId": "tiktok.social",
    "legacyDataInterface": null,
    "v1": true
  },
  {
    "id": "live.room_stats",
    "dataInterface": "RoomStatsAutomationData",
    "scope": "processing",
    "legacyId": "tiktok.room_stats",
    "legacyDataInterface": null,
    "v1": true
  },
  {
    "id": "live.connected",
    "dataInterface": "ConnectionAutomationData",
    "scope": "processing",
    "legacyId": "tiktok.connected",
    "legacyDataInterface": null,
    "v1": true
  },
  {
    "id": "live.disconnected",
    "dataInterface": "ConnectionAutomationData",
    "scope": "processing",
    "legacyId": "tiktok.disconnected",
    "legacyDataInterface": null,
    "v1": true
  },
  {
    "id": "live.subscription",
    "dataInterface": "SubscriptionAutomationData",
    "scope": "user",
    "legacyId": "tiktok.subscribe",
    "legacyDataInterface": "SubscribeAutomationData",
    "v1": true
  },
  {
    "id": "live.envelope",
    "dataInterface": "EnvelopeAutomationData",
    "scope": "processing",
    "legacyId": "tiktok.envelope",
    "legacyDataInterface": null,
    "v1": true
  },
  {
    "id": "live.control",
    "dataInterface": "ControlAutomationData",
    "scope": "processing",
    "legacyId": "tiktok.control",
    "legacyDataInterface": null,
    "v1": true
  },
  {
    "id": "live.question",
    "dataInterface": "QuestionAutomationData",
    "scope": "user",
    "legacyId": "tiktok.question",
    "legacyDataInterface": null,
    "v1": true
  },
  {
    "id": "live.room_pin",
    "dataInterface": "RoomPinAutomationData",
    "scope": "user",
    "legacyId": "tiktok.room_pin",
    "legacyDataInterface": null,
    "v1": true
  },
  {
    "id": "live.room_notice",
    "dataInterface": "RoomAutomationData",
    "scope": "processing",
    "legacyId": "tiktok.room_notice",
    "legacyDataInterface": null,
    "v1": true
  },
  {
    "id": "live.banner",
    "dataInterface": "BannerAutomationData",
    "scope": "processing",
    "legacyId": "tiktok.banner",
    "legacyDataInterface": null,
    "v1": true
  },
  {
    "id": "live.goal_update",
    "dataInterface": "GoalUpdateAutomationData",
    "scope": "processing",
    "legacyId": "tiktok.goal_update",
    "legacyDataInterface": null,
    "v1": true
  },
  {
    "id": "live.link_mic",
    "dataInterface": "LinkMicAutomationData",
    "scope": "processing",
    "legacyId": "tiktok.link_mic",
    "legacyDataInterface": null,
    "v1": true
  },
  {
    "id": "points.awarded",
    "dataInterface": "PointsAwardedAutomationData",
    "scope": "processing",
    "legacyId": null,
    "legacyDataInterface": null,
    "v1": true
  },
  {
    "id": "plugin.emit",
    "dataInterface": "PluginEmitAutomationData",
    "scope": "processing",
    "legacyId": null,
    "legacyDataInterface": null,
    "v1": true
  },
  {
    "id": "competition.started",
    "dataInterface": "CompetitionAutomationData",
    "scope": "processing",
    "legacyId": null,
    "legacyDataInterface": null,
    "v1": true
  },
  {
    "id": "competition.paused",
    "dataInterface": "CompetitionAutomationData",
    "scope": "processing",
    "legacyId": null,
    "legacyDataInterface": null,
    "v1": true
  },
  {
    "id": "competition.resumed",
    "dataInterface": "CompetitionAutomationData",
    "scope": "processing",
    "legacyId": null,
    "legacyDataInterface": null,
    "v1": true
  },
  {
    "id": "competition.cancelled",
    "dataInterface": "CompetitionAutomationData",
    "scope": "processing",
    "legacyId": null,
    "legacyDataInterface": null,
    "v1": true
  },
  {
    "id": "competition.finished",
    "dataInterface": "CompetitionAutomationData",
    "scope": "processing",
    "legacyId": null,
    "legacyDataInterface": null,
    "v1": true
  },
  {
    "id": "competition.winner.selected",
    "dataInterface": "CompetitionAutomationData",
    "scope": "processing",
    "legacyId": null,
    "legacyDataInterface": null,
    "v1": true
  },
  {
    "id": "competition.action.completed",
    "dataInterface": "CompetitionAutomationData",
    "scope": "processing",
    "legacyId": null,
    "legacyDataInterface": null,
    "v1": true
  },
  {
    "id": "competition.action.failed",
    "dataInterface": "CompetitionAutomationData",
    "scope": "processing",
    "legacyId": null,
    "legacyDataInterface": null,
    "v1": true
  }
] as const;

/** V1 event types published by the host automation boundary. */
export const BUILTIN_EVENT_TYPES = [
  "tiktok.chat",
  "tiktok.emote_chat",
  "tiktok.gift",
  "tiktok.like",
  "tiktok.follow",
  "tiktok.share",
  "tiktok.repost",
  "tiktok.join",
  "tiktok.social",
  "tiktok.room_stats",
  "tiktok.connected",
  "tiktok.disconnected",
  "tiktok.subscribe",
  "tiktok.envelope",
  "tiktok.control",
  "tiktok.question",
  "tiktok.room_pin",
  "tiktok.room_notice",
  "tiktok.banner",
  "tiktok.goal_update",
  "tiktok.link_mic",
  "live.chat",
  "live.emote_chat",
  "live.gift",
  "live.like",
  "live.follow",
  "live.share",
  "live.repost",
  "live.join",
  "live.social",
  "live.room_stats",
  "live.connected",
  "live.disconnected",
  "live.subscription",
  "live.envelope",
  "live.control",
  "live.question",
  "live.room_pin",
  "live.room_notice",
  "live.banner",
  "live.goal_update",
  "live.link_mic",
  "points.awarded",
  "plugin.emit",
  "competition.started",
  "competition.paused",
  "competition.resumed",
  "competition.cancelled",
  "competition.finished",
  "competition.winner.selected",
  "competition.action.completed",
  "competition.action.failed"
] as const;

/** Data contract selected for each V1 built-in event envelope. */
export const BUILTIN_EVENT_CONTRACTS: Record<(typeof BUILTIN_EVENT_TYPES)[number], string> = {
  "tiktok.chat": "ChatAutomationData",
  "tiktok.emote_chat": "EmoteChatAutomationData",
  "tiktok.gift": "GiftAutomationData",
  "tiktok.like": "LikeAutomationData",
  "tiktok.follow": "SocialAutomationData",
  "tiktok.share": "SocialAutomationData",
  "tiktok.repost": "SocialAutomationData",
  "tiktok.join": "MemberAutomationData",
  "tiktok.social": "SocialAutomationData",
  "tiktok.room_stats": "RoomStatsAutomationData",
  "tiktok.connected": "ConnectionAutomationData",
  "tiktok.disconnected": "ConnectionAutomationData",
  "tiktok.subscribe": "SubscribeAutomationData",
  "tiktok.envelope": "EnvelopeAutomationData",
  "tiktok.control": "ControlAutomationData",
  "tiktok.question": "QuestionAutomationData",
  "tiktok.room_pin": "RoomPinAutomationData",
  "tiktok.room_notice": "RoomAutomationData",
  "tiktok.banner": "BannerAutomationData",
  "tiktok.goal_update": "GoalUpdateAutomationData",
  "tiktok.link_mic": "LinkMicAutomationData",
  "live.chat": "ChatAutomationData",
  "live.emote_chat": "EmoteChatAutomationData",
  "live.gift": "LiveGiftAutomationData",
  "live.like": "LikeAutomationData",
  "live.follow": "SocialAutomationData",
  "live.share": "SocialAutomationData",
  "live.repost": "SocialAutomationData",
  "live.join": "MemberAutomationData",
  "live.social": "SocialAutomationData",
  "live.room_stats": "RoomStatsAutomationData",
  "live.connected": "ConnectionAutomationData",
  "live.disconnected": "ConnectionAutomationData",
  "live.subscription": "SubscriptionAutomationData",
  "live.envelope": "EnvelopeAutomationData",
  "live.control": "ControlAutomationData",
  "live.question": "QuestionAutomationData",
  "live.room_pin": "RoomPinAutomationData",
  "live.room_notice": "RoomAutomationData",
  "live.banner": "BannerAutomationData",
  "live.goal_update": "GoalUpdateAutomationData",
  "live.link_mic": "LinkMicAutomationData",
  "points.awarded": "PointsAwardedAutomationData",
  "plugin.emit": "PluginEmitAutomationData",
  "competition.started": "CompetitionAutomationData",
  "competition.paused": "CompetitionAutomationData",
  "competition.resumed": "CompetitionAutomationData",
  "competition.cancelled": "CompetitionAutomationData",
  "competition.finished": "CompetitionAutomationData",
  "competition.winner.selected": "CompetitionAutomationData",
  "competition.action.completed": "CompetitionAutomationData",
  "competition.action.failed": "CompetitionAutomationData"
};
