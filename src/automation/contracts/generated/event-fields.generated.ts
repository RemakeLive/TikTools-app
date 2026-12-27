// THIS FILE IS GENERATED. Run bun scripts/task.ts contracts.

export const USER_SAMPLE = {
  "avatarUrl": "sample",
  "isModerator": false,
  "isSubscriber": false,
  "nickname": "Viewer Demo",
  "secUid": "",
  "uniqueId": "usuario_demo",
  "userId": "1"
} as const;

export const ENVELOPE_FIELDS = [
  {
    "path": "event.user.avatarUrl",
    "tsType": "string | null",
    "kind": "string",
    "optional": true,
    "label": {
      "default": "Avatar Url",
      "i18key": "automation.event.field.event.user.avatarUrl.label"
    },
    "hint": {
      "default": "AutomationUser.avatarUrl",
      "i18key": "automation.event.field.event.user.avatarUrl.hint"
    }
  },
  {
    "path": "event.user.isModerator",
    "tsType": "boolean | null",
    "kind": "boolean",
    "optional": true,
    "label": {
      "default": "Is Moderator",
      "i18key": "automation.event.field.event.user.isModerator.label"
    },
    "hint": {
      "default": "AutomationUser.isModerator",
      "i18key": "automation.event.field.event.user.isModerator.hint"
    }
  },
  {
    "path": "event.user.isSubscriber",
    "tsType": "boolean | null",
    "kind": "boolean",
    "optional": true,
    "label": {
      "default": "Is Subscriber",
      "i18key": "automation.event.field.event.user.isSubscriber.label"
    },
    "hint": {
      "default": "AutomationUser.isSubscriber",
      "i18key": "automation.event.field.event.user.isSubscriber.hint"
    }
  },
  {
    "path": "event.user.nickname",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Nickname",
      "i18key": "automation.event.field.event.user.nickname.label"
    },
    "hint": {
      "default": "AutomationUser.nickname",
      "i18key": "automation.event.field.event.user.nickname.hint"
    }
  },
  {
    "path": "event.user.secUid",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Sec Uid",
      "i18key": "automation.event.field.event.user.secUid.label"
    },
    "hint": {
      "default": "AutomationUser.secUid",
      "i18key": "automation.event.field.event.user.secUid.hint"
    }
  },
  {
    "path": "event.user.uniqueId",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Unique Id",
      "i18key": "automation.event.field.event.user.uniqueId.label"
    },
    "hint": {
      "default": "AutomationUser.uniqueId",
      "i18key": "automation.event.field.event.user.uniqueId.hint"
    }
  },
  {
    "path": "event.user.userId",
    "tsType": "string | null",
    "kind": "string",
    "optional": true,
    "label": {
      "default": "User Id",
      "i18key": "automation.event.field.event.user.userId.label"
    },
    "hint": {
      "default": "AutomationUser.userId",
      "i18key": "automation.event.field.event.user.userId.hint"
    }
  }
] as const;

export const OPTIONAL_USER_FIELDS = ENVELOPE_FIELDS.map((field) => ({ ...field, optional: true } as const));

export const DATA_FIELDS_CONNECTION_AUTOMATION_DATA = [
  {
    "path": "event.data.roomId",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Room Id",
      "i18key": "automation.event.field.event.data.roomId.label"
    },
    "hint": {
      "default": "ConnectionAutomationData.roomId",
      "i18key": "automation.event.field.event.data.roomId.hint"
    },
    "sourceField": "roomId"
  },
  {
    "path": "event.data.uniqueId",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Unique Id",
      "i18key": "automation.event.field.event.data.uniqueId.label"
    },
    "hint": {
      "default": "ConnectionAutomationData.uniqueId",
      "i18key": "automation.event.field.event.data.uniqueId.hint"
    },
    "sourceField": "uniqueId"
  }
] as const;

export const NEUTRAL_DATA_FIELDS_CHAT_AUTOMATION_DATA = [
  {
    "path": "event.data.args",
    "tsType": "string | null",
    "kind": "string",
    "optional": true,
    "label": {
      "default": "Args",
      "i18key": "automation.event.field.event.data.args.label"
    },
    "hint": {
      "default": "ChatAutomationData.args",
      "i18key": "automation.event.field.event.data.args.hint"
    },
    "sourceField": "args"
  },
  {
    "path": "event.data.command",
    "tsType": "string | null",
    "kind": "string",
    "optional": true,
    "label": {
      "default": "Command",
      "i18key": "automation.event.field.event.data.command.label"
    },
    "hint": {
      "default": "ChatAutomationData.command",
      "i18key": "automation.event.field.event.data.command.hint"
    },
    "sourceField": "command"
  },
  {
    "path": "event.data.comment",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Comment",
      "i18key": "automation.event.field.event.data.comment.label"
    },
    "hint": {
      "default": "ChatAutomationData.comment",
      "i18key": "automation.event.field.event.data.comment.hint"
    },
    "sourceField": "comment"
  },
  {
    "path": "event.data.emotes",
    "tsType": "{ \"emoteType\": number | null; \"id\": string; \"imageUrl\": string | null; \"index\": number | null; \"packageId\": string | null; \"shortcode\": string | null }[]",
    "kind": "array",
    "optional": true,
    "label": {
      "default": "Emotes",
      "i18key": "automation.event.field.event.data.emotes.label"
    },
    "hint": {
      "default": "ChatAutomationData.emotes",
      "i18key": "automation.event.field.event.data.emotes.hint"
    },
    "sourceField": "emotes"
  },
  {
    "path": "event.data.isHistory",
    "tsType": "boolean",
    "kind": "boolean",
    "optional": false,
    "label": {
      "default": "Is History",
      "i18key": "automation.event.field.event.data.isHistory.label"
    },
    "hint": {
      "default": "ChatAutomationData.isHistory",
      "i18key": "automation.event.field.event.data.isHistory.hint"
    },
    "sourceField": "isHistory"
  },
  {
    "path": "event.data.method",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Method",
      "i18key": "automation.event.field.event.data.method.label"
    },
    "hint": {
      "default": "ChatAutomationData.method",
      "i18key": "automation.event.field.event.data.method.hint"
    },
    "sourceField": "method"
  },
  {
    "path": "event.data.msgId",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Msg Id",
      "i18key": "automation.event.field.event.data.msgId.label"
    },
    "hint": {
      "default": "ChatAutomationData.msgId",
      "i18key": "automation.event.field.event.data.msgId.hint"
    },
    "sourceField": "msgId"
  },
  {
    "path": "event.data.prefix",
    "tsType": "string | null",
    "kind": "string",
    "optional": true,
    "label": {
      "default": "Prefix",
      "i18key": "automation.event.field.event.data.prefix.label"
    },
    "hint": {
      "default": "ChatAutomationData.prefix",
      "i18key": "automation.event.field.event.data.prefix.hint"
    },
    "sourceField": "prefix"
  }
] as const;

export const NEUTRAL_DATA_FIELDS_EMOTE_CHAT_AUTOMATION_DATA = [
  {
    "path": "event.data.emotes",
    "tsType": "{ \"emoteType\": number | null; \"id\": string; \"imageUrl\": string | null; \"index\": number | null; \"packageId\": string | null; \"shortcode\": string | null }[]",
    "kind": "array",
    "optional": true,
    "label": {
      "default": "Emotes",
      "i18key": "automation.event.field.event.data.emotes.label"
    },
    "hint": {
      "default": "EmoteChatAutomationData.emotes",
      "i18key": "automation.event.field.event.data.emotes.hint"
    },
    "sourceField": "emotes"
  },
  {
    "path": "event.data.isHistory",
    "tsType": "boolean",
    "kind": "boolean",
    "optional": false,
    "label": {
      "default": "Is History",
      "i18key": "automation.event.field.event.data.isHistory.label"
    },
    "hint": {
      "default": "EmoteChatAutomationData.isHistory",
      "i18key": "automation.event.field.event.data.isHistory.hint"
    },
    "sourceField": "isHistory"
  },
  {
    "path": "event.data.method",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Method",
      "i18key": "automation.event.field.event.data.method.label"
    },
    "hint": {
      "default": "EmoteChatAutomationData.method",
      "i18key": "automation.event.field.event.data.method.hint"
    },
    "sourceField": "method"
  },
  {
    "path": "event.data.msgId",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Msg Id",
      "i18key": "automation.event.field.event.data.msgId.label"
    },
    "hint": {
      "default": "EmoteChatAutomationData.msgId",
      "i18key": "automation.event.field.event.data.msgId.hint"
    },
    "sourceField": "msgId"
  }
] as const;

export const DATA_FIELDS_LIVE_GIFT_AUTOMATION_DATA = [
  {
    "path": "event.data.aggregation",
    "tsType": "{ \"cumulative\": number; \"diamonds\": number; \"increment\": number } | null",
    "kind": "object",
    "optional": true,
    "label": {
      "default": "Aggregation",
      "i18key": "automation.event.field.event.data.aggregation.label"
    },
    "hint": {
      "default": "LiveGiftAutomationData.aggregation",
      "i18key": "automation.event.field.event.data.aggregation.hint"
    },
    "sourceField": "aggregation"
  },
  {
    "path": "event.data.amount",
    "tsType": "string | null",
    "kind": "string",
    "optional": true,
    "label": {
      "default": "Amount",
      "i18key": "automation.event.field.event.data.amount.label"
    },
    "hint": {
      "default": "LiveGiftAutomationData.amount",
      "i18key": "automation.event.field.event.data.amount.hint"
    },
    "sourceField": "amount"
  },
  {
    "path": "event.data.comboCount",
    "tsType": "number",
    "kind": "number",
    "optional": false,
    "label": {
      "default": "Combo Count",
      "i18key": "automation.event.field.event.data.comboCount.label"
    },
    "hint": {
      "default": "LiveGiftAutomationData.comboCount",
      "i18key": "automation.event.field.event.data.comboCount.hint"
    },
    "sourceField": "comboCount"
  },
  {
    "path": "event.data.diamondCount",
    "tsType": "number",
    "kind": "number",
    "optional": false,
    "label": {
      "default": "Diamond Count",
      "i18key": "automation.event.field.event.data.diamondCount.label"
    },
    "hint": {
      "default": "LiveGiftAutomationData.diamondCount",
      "i18key": "automation.event.field.event.data.diamondCount.hint"
    },
    "sourceField": "diamondCount"
  },
  {
    "path": "event.data.giftIconUrl",
    "tsType": "string | null",
    "kind": "string",
    "optional": true,
    "label": {
      "default": "Gift Icon Url",
      "i18key": "automation.event.field.event.data.giftIconUrl.label"
    },
    "hint": {
      "default": "LiveGiftAutomationData.giftIconUrl",
      "i18key": "automation.event.field.event.data.giftIconUrl.hint"
    },
    "sourceField": "giftIconUrl"
  },
  {
    "path": "event.data.giftId",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Gift Id",
      "i18key": "automation.event.field.event.data.giftId.label"
    },
    "hint": {
      "default": "LiveGiftAutomationData.giftId",
      "i18key": "automation.event.field.event.data.giftId.hint"
    },
    "sourceField": "giftId"
  },
  {
    "path": "event.data.giftName",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Gift Name",
      "i18key": "automation.event.field.event.data.giftName.label"
    },
    "hint": {
      "default": "LiveGiftAutomationData.giftName",
      "i18key": "automation.event.field.event.data.giftName.hint"
    },
    "sourceField": "giftName"
  },
  {
    "path": "event.data.groupId",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Group Id",
      "i18key": "automation.event.field.event.data.groupId.label"
    },
    "hint": {
      "default": "LiveGiftAutomationData.groupId",
      "i18key": "automation.event.field.event.data.groupId.hint"
    },
    "sourceField": "groupId"
  },
  {
    "path": "event.data.isHistory",
    "tsType": "boolean",
    "kind": "boolean",
    "optional": false,
    "label": {
      "default": "Is History",
      "i18key": "automation.event.field.event.data.isHistory.label"
    },
    "hint": {
      "default": "LiveGiftAutomationData.isHistory",
      "i18key": "automation.event.field.event.data.isHistory.hint"
    },
    "sourceField": "isHistory"
  },
  {
    "path": "event.data.method",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Method",
      "i18key": "automation.event.field.event.data.method.label"
    },
    "hint": {
      "default": "LiveGiftAutomationData.method",
      "i18key": "automation.event.field.event.data.method.hint"
    },
    "sourceField": "method"
  },
  {
    "path": "event.data.msgId",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Msg Id",
      "i18key": "automation.event.field.event.data.msgId.label"
    },
    "hint": {
      "default": "LiveGiftAutomationData.msgId",
      "i18key": "automation.event.field.event.data.msgId.hint"
    },
    "sourceField": "msgId"
  },
  {
    "path": "event.data.repeatCount",
    "tsType": "number",
    "kind": "number",
    "optional": false,
    "label": {
      "default": "Repeat Count",
      "i18key": "automation.event.field.event.data.repeatCount.label"
    },
    "hint": {
      "default": "LiveGiftAutomationData.repeatCount",
      "i18key": "automation.event.field.event.data.repeatCount.hint"
    },
    "sourceField": "repeatCount"
  },
  {
    "path": "event.data.repeatEnd",
    "tsType": "boolean",
    "kind": "boolean",
    "optional": false,
    "label": {
      "default": "Repeat End",
      "i18key": "automation.event.field.event.data.repeatEnd.label"
    },
    "hint": {
      "default": "LiveGiftAutomationData.repeatEnd",
      "i18key": "automation.event.field.event.data.repeatEnd.hint"
    },
    "sourceField": "repeatEnd"
  },
  {
    "path": "event.data.streakable",
    "tsType": "boolean",
    "kind": "boolean",
    "optional": false,
    "label": {
      "default": "Streakable",
      "i18key": "automation.event.field.event.data.streakable.label"
    },
    "hint": {
      "default": "LiveGiftAutomationData.streakable",
      "i18key": "automation.event.field.event.data.streakable.hint"
    },
    "sourceField": "streakable"
  },
  {
    "path": "event.data.unit",
    "tsType": "string | null",
    "kind": "string",
    "optional": true,
    "label": {
      "default": "Unit",
      "i18key": "automation.event.field.event.data.unit.label"
    },
    "hint": {
      "default": "LiveGiftAutomationData.unit",
      "i18key": "automation.event.field.event.data.unit.hint"
    },
    "sourceField": "unit"
  }
] as const;

export const NEUTRAL_DATA_FIELDS_LIKE_AUTOMATION_DATA = [
  {
    "path": "event.data.aggregation",
    "tsType": "{ \"global\": { \"previous\": number; \"total\": number } | null; \"user\": { \"previous\": number; \"total\": number } | null } | null",
    "kind": "object",
    "optional": true,
    "label": {
      "default": "Aggregation",
      "i18key": "automation.event.field.event.data.aggregation.label"
    },
    "hint": {
      "default": "LikeAutomationData.aggregation",
      "i18key": "automation.event.field.event.data.aggregation.hint"
    },
    "sourceField": "aggregation"
  },
  {
    "path": "event.data.count",
    "tsType": "number",
    "kind": "number",
    "optional": false,
    "label": {
      "default": "Count",
      "i18key": "automation.event.field.event.data.count.label"
    },
    "hint": {
      "default": "LikeAutomationData.count",
      "i18key": "automation.event.field.event.data.count.hint"
    },
    "sourceField": "count"
  },
  {
    "path": "event.data.isHistory",
    "tsType": "boolean",
    "kind": "boolean",
    "optional": false,
    "label": {
      "default": "Is History",
      "i18key": "automation.event.field.event.data.isHistory.label"
    },
    "hint": {
      "default": "LikeAutomationData.isHistory",
      "i18key": "automation.event.field.event.data.isHistory.hint"
    },
    "sourceField": "isHistory"
  },
  {
    "path": "event.data.method",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Method",
      "i18key": "automation.event.field.event.data.method.label"
    },
    "hint": {
      "default": "LikeAutomationData.method",
      "i18key": "automation.event.field.event.data.method.hint"
    },
    "sourceField": "method"
  },
  {
    "path": "event.data.msgId",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Msg Id",
      "i18key": "automation.event.field.event.data.msgId.label"
    },
    "hint": {
      "default": "LikeAutomationData.msgId",
      "i18key": "automation.event.field.event.data.msgId.hint"
    },
    "sourceField": "msgId"
  },
  {
    "path": "event.data.total",
    "tsType": "number",
    "kind": "number",
    "optional": false,
    "label": {
      "default": "Total",
      "i18key": "automation.event.field.event.data.total.label"
    },
    "hint": {
      "default": "LikeAutomationData.total",
      "i18key": "automation.event.field.event.data.total.hint"
    },
    "sourceField": "total"
  },
  {
    "path": "event.data.aggregation.global.previous",
    "tsType": "number",
    "kind": "number",
    "optional": true,
    "label": {
      "default": "Previous observed room likes",
      "i18key": "automation.event.field.event.data.aggregation.global.previous.label"
    },
    "hint": {
      "default": "Optional observed counter; events without this counter do not match numeric comparisons.",
      "i18key": "automations.conditionPresets.observedCounterHint"
    }
  },
  {
    "path": "event.data.aggregation.global.total",
    "tsType": "number",
    "kind": "number",
    "optional": true,
    "label": {
      "default": "Observed room likes",
      "i18key": "automation.event.field.event.data.aggregation.global.total.label"
    },
    "hint": {
      "default": "Optional observed counter; events without this counter do not match numeric comparisons.",
      "i18key": "automations.conditionPresets.observedCounterHint"
    }
  },
  {
    "path": "event.data.aggregation.user.previous",
    "tsType": "number",
    "kind": "number",
    "optional": true,
    "label": {
      "default": "Previous observed viewer likes",
      "i18key": "automation.event.field.event.data.aggregation.user.previous.label"
    },
    "hint": {
      "default": "Optional observed counter; events without this counter do not match numeric comparisons.",
      "i18key": "automations.conditionPresets.observedCounterHint"
    }
  },
  {
    "path": "event.data.aggregation.user.total",
    "tsType": "number",
    "kind": "number",
    "optional": true,
    "label": {
      "default": "Observed viewer likes",
      "i18key": "automation.event.field.event.data.aggregation.user.total.label"
    },
    "hint": {
      "default": "Optional observed counter; events without this counter do not match numeric comparisons.",
      "i18key": "automations.conditionPresets.observedCounterHint"
    }
  }
] as const;

export const NEUTRAL_DATA_FIELDS_SOCIAL_AUTOMATION_DATA = [
  {
    "path": "event.data.action",
    "tsType": "number",
    "kind": "number",
    "optional": false,
    "label": {
      "default": "Action",
      "i18key": "automation.event.field.event.data.action.label"
    },
    "hint": {
      "default": "SocialAutomationData.action",
      "i18key": "automation.event.field.event.data.action.hint"
    },
    "sourceField": "action"
  },
  {
    "path": "event.data.followCount",
    "tsType": "number",
    "kind": "number",
    "optional": false,
    "label": {
      "default": "Follow Count",
      "i18key": "automation.event.field.event.data.followCount.label"
    },
    "hint": {
      "default": "SocialAutomationData.followCount",
      "i18key": "automation.event.field.event.data.followCount.hint"
    },
    "sourceField": "followCount"
  },
  {
    "path": "event.data.isHistory",
    "tsType": "boolean",
    "kind": "boolean",
    "optional": false,
    "label": {
      "default": "Is History",
      "i18key": "automation.event.field.event.data.isHistory.label"
    },
    "hint": {
      "default": "SocialAutomationData.isHistory",
      "i18key": "automation.event.field.event.data.isHistory.hint"
    },
    "sourceField": "isHistory"
  },
  {
    "path": "event.data.method",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Method",
      "i18key": "automation.event.field.event.data.method.label"
    },
    "hint": {
      "default": "SocialAutomationData.method",
      "i18key": "automation.event.field.event.data.method.hint"
    },
    "sourceField": "method"
  },
  {
    "path": "event.data.msgId",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Msg Id",
      "i18key": "automation.event.field.event.data.msgId.label"
    },
    "hint": {
      "default": "SocialAutomationData.msgId",
      "i18key": "automation.event.field.event.data.msgId.hint"
    },
    "sourceField": "msgId"
  },
  {
    "path": "event.data.shareCount",
    "tsType": "number",
    "kind": "number",
    "optional": false,
    "label": {
      "default": "Share Count",
      "i18key": "automation.event.field.event.data.shareCount.label"
    },
    "hint": {
      "default": "SocialAutomationData.shareCount",
      "i18key": "automation.event.field.event.data.shareCount.hint"
    },
    "sourceField": "shareCount"
  }
] as const;

export const NEUTRAL_DATA_FIELDS_MEMBER_AUTOMATION_DATA = [
  {
    "path": "event.data.action",
    "tsType": "number",
    "kind": "number",
    "optional": false,
    "label": {
      "default": "Action",
      "i18key": "automation.event.field.event.data.action.label"
    },
    "hint": {
      "default": "MemberAutomationData.action",
      "i18key": "automation.event.field.event.data.action.hint"
    },
    "sourceField": "action"
  },
  {
    "path": "event.data.isHistory",
    "tsType": "boolean",
    "kind": "boolean",
    "optional": false,
    "label": {
      "default": "Is History",
      "i18key": "automation.event.field.event.data.isHistory.label"
    },
    "hint": {
      "default": "MemberAutomationData.isHistory",
      "i18key": "automation.event.field.event.data.isHistory.hint"
    },
    "sourceField": "isHistory"
  },
  {
    "path": "event.data.memberCount",
    "tsType": "number",
    "kind": "number",
    "optional": false,
    "label": {
      "default": "Member Count",
      "i18key": "automation.event.field.event.data.memberCount.label"
    },
    "hint": {
      "default": "MemberAutomationData.memberCount",
      "i18key": "automation.event.field.event.data.memberCount.hint"
    },
    "sourceField": "memberCount"
  },
  {
    "path": "event.data.method",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Method",
      "i18key": "automation.event.field.event.data.method.label"
    },
    "hint": {
      "default": "MemberAutomationData.method",
      "i18key": "automation.event.field.event.data.method.hint"
    },
    "sourceField": "method"
  },
  {
    "path": "event.data.msgId",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Msg Id",
      "i18key": "automation.event.field.event.data.msgId.label"
    },
    "hint": {
      "default": "MemberAutomationData.msgId",
      "i18key": "automation.event.field.event.data.msgId.hint"
    },
    "sourceField": "msgId"
  }
] as const;

export const NEUTRAL_DATA_FIELDS_ROOM_STATS_AUTOMATION_DATA = [
  {
    "path": "event.data.anonymous",
    "tsType": "number",
    "kind": "number",
    "optional": false,
    "label": {
      "default": "Anonymous",
      "i18key": "automation.event.field.event.data.anonymous.label"
    },
    "hint": {
      "default": "RoomStatsAutomationData.anonymous",
      "i18key": "automation.event.field.event.data.anonymous.hint"
    },
    "sourceField": "anonymous"
  },
  {
    "path": "event.data.isHistory",
    "tsType": "boolean",
    "kind": "boolean",
    "optional": false,
    "label": {
      "default": "Is History",
      "i18key": "automation.event.field.event.data.isHistory.label"
    },
    "hint": {
      "default": "RoomStatsAutomationData.isHistory",
      "i18key": "automation.event.field.event.data.isHistory.hint"
    },
    "sourceField": "isHistory"
  },
  {
    "path": "event.data.method",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Method",
      "i18key": "automation.event.field.event.data.method.label"
    },
    "hint": {
      "default": "RoomStatsAutomationData.method",
      "i18key": "automation.event.field.event.data.method.hint"
    },
    "sourceField": "method"
  },
  {
    "path": "event.data.msgId",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Msg Id",
      "i18key": "automation.event.field.event.data.msgId.label"
    },
    "hint": {
      "default": "RoomStatsAutomationData.msgId",
      "i18key": "automation.event.field.event.data.msgId.hint"
    },
    "sourceField": "msgId"
  },
  {
    "path": "event.data.popularity",
    "tsType": "number",
    "kind": "number",
    "optional": false,
    "label": {
      "default": "Popularity",
      "i18key": "automation.event.field.event.data.popularity.label"
    },
    "hint": {
      "default": "RoomStatsAutomationData.popularity",
      "i18key": "automation.event.field.event.data.popularity.hint"
    },
    "sourceField": "popularity"
  },
  {
    "path": "event.data.totalUsers",
    "tsType": "number",
    "kind": "number",
    "optional": false,
    "label": {
      "default": "Total Users",
      "i18key": "automation.event.field.event.data.totalUsers.label"
    },
    "hint": {
      "default": "RoomStatsAutomationData.totalUsers",
      "i18key": "automation.event.field.event.data.totalUsers.hint"
    },
    "sourceField": "totalUsers"
  },
  {
    "path": "event.data.viewers",
    "tsType": "number",
    "kind": "number",
    "optional": false,
    "label": {
      "default": "Viewers",
      "i18key": "automation.event.field.event.data.viewers.label"
    },
    "hint": {
      "default": "RoomStatsAutomationData.viewers",
      "i18key": "automation.event.field.event.data.viewers.hint"
    },
    "sourceField": "viewers"
  }
] as const;

export const DATA_FIELDS_SUBSCRIPTION_AUTOMATION_DATA = [
  {
    "path": "event.data.action",
    "tsType": "number",
    "kind": "number",
    "optional": false,
    "label": {
      "default": "Action",
      "i18key": "automation.event.field.event.data.action.label"
    },
    "hint": {
      "default": "SubscriptionAutomationData.action",
      "i18key": "automation.event.field.event.data.action.hint"
    },
    "sourceField": "action"
  },
  {
    "path": "event.data.gifted",
    "tsType": "boolean",
    "kind": "boolean",
    "optional": false,
    "label": {
      "default": "Gifted",
      "i18key": "automation.event.field.event.data.gifted.label"
    },
    "hint": {
      "default": "SubscriptionAutomationData.gifted",
      "i18key": "automation.event.field.event.data.gifted.hint"
    },
    "sourceField": "gifted"
  },
  {
    "path": "event.data.isHistory",
    "tsType": "boolean",
    "kind": "boolean",
    "optional": false,
    "label": {
      "default": "Is History",
      "i18key": "automation.event.field.event.data.isHistory.label"
    },
    "hint": {
      "default": "SubscriptionAutomationData.isHistory",
      "i18key": "automation.event.field.event.data.isHistory.hint"
    },
    "sourceField": "isHistory"
  },
  {
    "path": "event.data.memberCount",
    "tsType": "number",
    "kind": "number",
    "optional": false,
    "label": {
      "default": "Member Count",
      "i18key": "automation.event.field.event.data.memberCount.label"
    },
    "hint": {
      "default": "SubscriptionAutomationData.memberCount",
      "i18key": "automation.event.field.event.data.memberCount.hint"
    },
    "sourceField": "memberCount"
  },
  {
    "path": "event.data.method",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Method",
      "i18key": "automation.event.field.event.data.method.label"
    },
    "hint": {
      "default": "SubscriptionAutomationData.method",
      "i18key": "automation.event.field.event.data.method.hint"
    },
    "sourceField": "method"
  },
  {
    "path": "event.data.months",
    "tsType": "number | null",
    "kind": "number",
    "optional": true,
    "label": {
      "default": "Months",
      "i18key": "automation.event.field.event.data.months.label"
    },
    "hint": {
      "default": "SubscriptionAutomationData.months",
      "i18key": "automation.event.field.event.data.months.hint"
    },
    "sourceField": "months"
  },
  {
    "path": "event.data.msgId",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Msg Id",
      "i18key": "automation.event.field.event.data.msgId.label"
    },
    "hint": {
      "default": "SubscriptionAutomationData.msgId",
      "i18key": "automation.event.field.event.data.msgId.hint"
    },
    "sourceField": "msgId"
  },
  {
    "path": "event.data.tier",
    "tsType": "string | null",
    "kind": "string",
    "optional": true,
    "label": {
      "default": "Tier",
      "i18key": "automation.event.field.event.data.tier.label"
    },
    "hint": {
      "default": "SubscriptionAutomationData.tier",
      "i18key": "automation.event.field.event.data.tier.hint"
    },
    "sourceField": "tier"
  }
] as const;

export const NEUTRAL_DATA_FIELDS_ENVELOPE_AUTOMATION_DATA = [
  {
    "path": "event.data.businessType",
    "tsType": "number",
    "kind": "number",
    "optional": false,
    "label": {
      "default": "Business Type",
      "i18key": "automation.event.field.event.data.businessType.label"
    },
    "hint": {
      "default": "EnvelopeAutomationData.businessType",
      "i18key": "automation.event.field.event.data.businessType.hint"
    },
    "sourceField": "businessType"
  },
  {
    "path": "event.data.createAt",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Create At",
      "i18key": "automation.event.field.event.data.createAt.label"
    },
    "hint": {
      "default": "EnvelopeAutomationData.createAt",
      "i18key": "automation.event.field.event.data.createAt.hint"
    },
    "sourceField": "createAt"
  },
  {
    "path": "event.data.diamondCount",
    "tsType": "number",
    "kind": "number",
    "optional": false,
    "label": {
      "default": "Diamond Count",
      "i18key": "automation.event.field.event.data.diamondCount.label"
    },
    "hint": {
      "default": "EnvelopeAutomationData.diamondCount",
      "i18key": "automation.event.field.event.data.diamondCount.hint"
    },
    "sourceField": "diamondCount"
  },
  {
    "path": "event.data.display",
    "tsType": "number",
    "kind": "number",
    "optional": false,
    "label": {
      "default": "Display",
      "i18key": "automation.event.field.event.data.display.label"
    },
    "hint": {
      "default": "EnvelopeAutomationData.display",
      "i18key": "automation.event.field.event.data.display.hint"
    },
    "sourceField": "display"
  },
  {
    "path": "event.data.envelopeId",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Envelope Id",
      "i18key": "automation.event.field.event.data.envelopeId.label"
    },
    "hint": {
      "default": "EnvelopeAutomationData.envelopeId",
      "i18key": "automation.event.field.event.data.envelopeId.hint"
    },
    "sourceField": "envelopeId"
  },
  {
    "path": "event.data.envelopeIdc",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Envelope Idc",
      "i18key": "automation.event.field.event.data.envelopeIdc.label"
    },
    "hint": {
      "default": "EnvelopeAutomationData.envelopeIdc",
      "i18key": "automation.event.field.event.data.envelopeIdc.hint"
    },
    "sourceField": "envelopeIdc"
  },
  {
    "path": "event.data.followShowStatus",
    "tsType": "number",
    "kind": "number",
    "optional": false,
    "label": {
      "default": "Follow Show Status",
      "i18key": "automation.event.field.event.data.followShowStatus.label"
    },
    "hint": {
      "default": "EnvelopeAutomationData.followShowStatus",
      "i18key": "automation.event.field.event.data.followShowStatus.hint"
    },
    "sourceField": "followShowStatus"
  },
  {
    "path": "event.data.isHistory",
    "tsType": "boolean",
    "kind": "boolean",
    "optional": false,
    "label": {
      "default": "Is History",
      "i18key": "automation.event.field.event.data.isHistory.label"
    },
    "hint": {
      "default": "EnvelopeAutomationData.isHistory",
      "i18key": "automation.event.field.event.data.isHistory.hint"
    },
    "sourceField": "isHistory"
  },
  {
    "path": "event.data.method",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Method",
      "i18key": "automation.event.field.event.data.method.label"
    },
    "hint": {
      "default": "EnvelopeAutomationData.method",
      "i18key": "automation.event.field.event.data.method.hint"
    },
    "sourceField": "method"
  },
  {
    "path": "event.data.msgId",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Msg Id",
      "i18key": "automation.event.field.event.data.msgId.label"
    },
    "hint": {
      "default": "EnvelopeAutomationData.msgId",
      "i18key": "automation.event.field.event.data.msgId.hint"
    },
    "sourceField": "msgId"
  },
  {
    "path": "event.data.peopleCount",
    "tsType": "number",
    "kind": "number",
    "optional": false,
    "label": {
      "default": "People Count",
      "i18key": "automation.event.field.event.data.peopleCount.label"
    },
    "hint": {
      "default": "EnvelopeAutomationData.peopleCount",
      "i18key": "automation.event.field.event.data.peopleCount.hint"
    },
    "sourceField": "peopleCount"
  },
  {
    "path": "event.data.roomId",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Room Id",
      "i18key": "automation.event.field.event.data.roomId.label"
    },
    "hint": {
      "default": "EnvelopeAutomationData.roomId",
      "i18key": "automation.event.field.event.data.roomId.hint"
    },
    "sourceField": "roomId"
  },
  {
    "path": "event.data.sendUserAvatarUrl",
    "tsType": "string | null",
    "kind": "string",
    "optional": true,
    "label": {
      "default": "Send User Avatar Url",
      "i18key": "automation.event.field.event.data.sendUserAvatarUrl.label"
    },
    "hint": {
      "default": "EnvelopeAutomationData.sendUserAvatarUrl",
      "i18key": "automation.event.field.event.data.sendUserAvatarUrl.hint"
    },
    "sourceField": "sendUserAvatarUrl"
  },
  {
    "path": "event.data.sendUserId",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Send User Id",
      "i18key": "automation.event.field.event.data.sendUserId.label"
    },
    "hint": {
      "default": "EnvelopeAutomationData.sendUserId",
      "i18key": "automation.event.field.event.data.sendUserId.hint"
    },
    "sourceField": "sendUserId"
  },
  {
    "path": "event.data.sendUserName",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Send User Name",
      "i18key": "automation.event.field.event.data.sendUserName.label"
    },
    "hint": {
      "default": "EnvelopeAutomationData.sendUserName",
      "i18key": "automation.event.field.event.data.sendUserName.hint"
    },
    "sourceField": "sendUserName"
  },
  {
    "path": "event.data.skinId",
    "tsType": "number",
    "kind": "number",
    "optional": false,
    "label": {
      "default": "Skin Id",
      "i18key": "automation.event.field.event.data.skinId.label"
    },
    "hint": {
      "default": "EnvelopeAutomationData.skinId",
      "i18key": "automation.event.field.event.data.skinId.hint"
    },
    "sourceField": "skinId"
  },
  {
    "path": "event.data.superFanCount",
    "tsType": "number",
    "kind": "number",
    "optional": false,
    "label": {
      "default": "Super Fan Count",
      "i18key": "automation.event.field.event.data.superFanCount.label"
    },
    "hint": {
      "default": "EnvelopeAutomationData.superFanCount",
      "i18key": "automation.event.field.event.data.superFanCount.hint"
    },
    "sourceField": "superFanCount"
  },
  {
    "path": "event.data.unpackAt",
    "tsType": "number",
    "kind": "number",
    "optional": false,
    "label": {
      "default": "Unpack At",
      "i18key": "automation.event.field.event.data.unpackAt.label"
    },
    "hint": {
      "default": "EnvelopeAutomationData.unpackAt",
      "i18key": "automation.event.field.event.data.unpackAt.hint"
    },
    "sourceField": "unpackAt"
  },
  {
    "path": "event.data.voteCount",
    "tsType": "number",
    "kind": "number",
    "optional": false,
    "label": {
      "default": "Vote Count",
      "i18key": "automation.event.field.event.data.voteCount.label"
    },
    "hint": {
      "default": "EnvelopeAutomationData.voteCount",
      "i18key": "automation.event.field.event.data.voteCount.hint"
    },
    "sourceField": "voteCount"
  }
] as const;

export const NEUTRAL_DATA_FIELDS_CONTROL_AUTOMATION_DATA = [
  {
    "path": "event.data.action",
    "tsType": "number",
    "kind": "number",
    "optional": false,
    "label": {
      "default": "Action",
      "i18key": "automation.event.field.event.data.action.label"
    },
    "hint": {
      "default": "ControlAutomationData.action",
      "i18key": "automation.event.field.event.data.action.hint"
    },
    "sourceField": "action"
  },
  {
    "path": "event.data.floatStyle",
    "tsType": "number",
    "kind": "number",
    "optional": false,
    "label": {
      "default": "Float Style",
      "i18key": "automation.event.field.event.data.floatStyle.label"
    },
    "hint": {
      "default": "ControlAutomationData.floatStyle",
      "i18key": "automation.event.field.event.data.floatStyle.hint"
    },
    "sourceField": "floatStyle"
  },
  {
    "path": "event.data.floatText",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Float Text",
      "i18key": "automation.event.field.event.data.floatText.label"
    },
    "hint": {
      "default": "ControlAutomationData.floatText",
      "i18key": "automation.event.field.event.data.floatText.hint"
    },
    "sourceField": "floatText"
  },
  {
    "path": "event.data.isHistory",
    "tsType": "boolean",
    "kind": "boolean",
    "optional": false,
    "label": {
      "default": "Is History",
      "i18key": "automation.event.field.event.data.isHistory.label"
    },
    "hint": {
      "default": "ControlAutomationData.isHistory",
      "i18key": "automation.event.field.event.data.isHistory.hint"
    },
    "sourceField": "isHistory"
  },
  {
    "path": "event.data.kind",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Kind",
      "i18key": "automation.event.field.event.data.kind.label"
    },
    "hint": {
      "default": "ControlAutomationData.kind",
      "i18key": "automation.event.field.event.data.kind.hint"
    },
    "sourceField": "kind"
  },
  {
    "path": "event.data.method",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Method",
      "i18key": "automation.event.field.event.data.method.label"
    },
    "hint": {
      "default": "ControlAutomationData.method",
      "i18key": "automation.event.field.event.data.method.hint"
    },
    "sourceField": "method"
  },
  {
    "path": "event.data.msgId",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Msg Id",
      "i18key": "automation.event.field.event.data.msgId.label"
    },
    "hint": {
      "default": "ControlAutomationData.msgId",
      "i18key": "automation.event.field.event.data.msgId.hint"
    },
    "sourceField": "msgId"
  },
  {
    "path": "event.data.perceptionAudienceText",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Perception Audience Text",
      "i18key": "automation.event.field.event.data.perceptionAudienceText.label"
    },
    "hint": {
      "default": "ControlAutomationData.perceptionAudienceText",
      "i18key": "automation.event.field.event.data.perceptionAudienceText.hint"
    },
    "sourceField": "perceptionAudienceText"
  },
  {
    "path": "event.data.tips",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Tips",
      "i18key": "automation.event.field.event.data.tips.label"
    },
    "hint": {
      "default": "ControlAutomationData.tips",
      "i18key": "automation.event.field.event.data.tips.hint"
    },
    "sourceField": "tips"
  }
] as const;

export const NEUTRAL_DATA_FIELDS_QUESTION_AUTOMATION_DATA = [
  {
    "path": "event.data.answerFrom",
    "tsType": "number",
    "kind": "number",
    "optional": false,
    "label": {
      "default": "Answer From",
      "i18key": "automation.event.field.event.data.answerFrom.label"
    },
    "hint": {
      "default": "QuestionAutomationData.answerFrom",
      "i18key": "automation.event.field.event.data.answerFrom.hint"
    },
    "sourceField": "answerFrom"
  },
  {
    "path": "event.data.answerStatus",
    "tsType": "number",
    "kind": "number",
    "optional": false,
    "label": {
      "default": "Answer Status",
      "i18key": "automation.event.field.event.data.answerStatus.label"
    },
    "hint": {
      "default": "QuestionAutomationData.answerStatus",
      "i18key": "automation.event.field.event.data.answerStatus.hint"
    },
    "sourceField": "answerStatus"
  },
  {
    "path": "event.data.content",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Content",
      "i18key": "automation.event.field.event.data.content.label"
    },
    "hint": {
      "default": "QuestionAutomationData.content",
      "i18key": "automation.event.field.event.data.content.hint"
    },
    "sourceField": "content"
  },
  {
    "path": "event.data.createFrom",
    "tsType": "number",
    "kind": "number",
    "optional": false,
    "label": {
      "default": "Create From",
      "i18key": "automation.event.field.event.data.createFrom.label"
    },
    "hint": {
      "default": "QuestionAutomationData.createFrom",
      "i18key": "automation.event.field.event.data.createFrom.hint"
    },
    "sourceField": "createFrom"
  },
  {
    "path": "event.data.createTime",
    "tsType": "number",
    "kind": "number",
    "optional": false,
    "label": {
      "default": "Create Time",
      "i18key": "automation.event.field.event.data.createTime.label"
    },
    "hint": {
      "default": "QuestionAutomationData.createTime",
      "i18key": "automation.event.field.event.data.createTime.hint"
    },
    "sourceField": "createTime"
  },
  {
    "path": "event.data.isHistory",
    "tsType": "boolean",
    "kind": "boolean",
    "optional": false,
    "label": {
      "default": "Is History",
      "i18key": "automation.event.field.event.data.isHistory.label"
    },
    "hint": {
      "default": "QuestionAutomationData.isHistory",
      "i18key": "automation.event.field.event.data.isHistory.hint"
    },
    "sourceField": "isHistory"
  },
  {
    "path": "event.data.method",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Method",
      "i18key": "automation.event.field.event.data.method.label"
    },
    "hint": {
      "default": "QuestionAutomationData.method",
      "i18key": "automation.event.field.event.data.method.hint"
    },
    "sourceField": "method"
  },
  {
    "path": "event.data.msgId",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Msg Id",
      "i18key": "automation.event.field.event.data.msgId.label"
    },
    "hint": {
      "default": "QuestionAutomationData.msgId",
      "i18key": "automation.event.field.event.data.msgId.hint"
    },
    "sourceField": "msgId"
  },
  {
    "path": "event.data.questionId",
    "tsType": "number",
    "kind": "number",
    "optional": false,
    "label": {
      "default": "Question Id",
      "i18key": "automation.event.field.event.data.questionId.label"
    },
    "hint": {
      "default": "QuestionAutomationData.questionId",
      "i18key": "automation.event.field.event.data.questionId.hint"
    },
    "sourceField": "questionId"
  }
] as const;

export const NEUTRAL_DATA_FIELDS_ROOM_PIN_AUTOMATION_DATA = [
  {
    "path": "event.data.action",
    "tsType": "number",
    "kind": "number",
    "optional": false,
    "label": {
      "default": "Action",
      "i18key": "automation.event.field.event.data.action.label"
    },
    "hint": {
      "default": "RoomPinAutomationData.action",
      "i18key": "automation.event.field.event.data.action.hint"
    },
    "sourceField": "action"
  },
  {
    "path": "event.data.displayDuration",
    "tsType": "number",
    "kind": "number",
    "optional": false,
    "label": {
      "default": "Display Duration",
      "i18key": "automation.event.field.event.data.displayDuration.label"
    },
    "hint": {
      "default": "RoomPinAutomationData.displayDuration",
      "i18key": "automation.event.field.event.data.displayDuration.hint"
    },
    "sourceField": "displayDuration"
  },
  {
    "path": "event.data.ecStreamerKey",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Ec Streamer Key",
      "i18key": "automation.event.field.event.data.ecStreamerKey.label"
    },
    "hint": {
      "default": "RoomPinAutomationData.ecStreamerKey",
      "i18key": "automation.event.field.event.data.ecStreamerKey.hint"
    },
    "sourceField": "ecStreamerKey"
  },
  {
    "path": "event.data.isHistory",
    "tsType": "boolean",
    "kind": "boolean",
    "optional": false,
    "label": {
      "default": "Is History",
      "i18key": "automation.event.field.event.data.isHistory.label"
    },
    "hint": {
      "default": "RoomPinAutomationData.isHistory",
      "i18key": "automation.event.field.event.data.isHistory.hint"
    },
    "sourceField": "isHistory"
  },
  {
    "path": "event.data.method",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Method",
      "i18key": "automation.event.field.event.data.method.label"
    },
    "hint": {
      "default": "RoomPinAutomationData.method",
      "i18key": "automation.event.field.event.data.method.hint"
    },
    "sourceField": "method"
  },
  {
    "path": "event.data.msgId",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Msg Id",
      "i18key": "automation.event.field.event.data.msgId.label"
    },
    "hint": {
      "default": "RoomPinAutomationData.msgId",
      "i18key": "automation.event.field.event.data.msgId.hint"
    },
    "sourceField": "msgId"
  },
  {
    "path": "event.data.pinMsgId",
    "tsType": "number",
    "kind": "number",
    "optional": false,
    "label": {
      "default": "Pin Msg Id",
      "i18key": "automation.event.field.event.data.pinMsgId.label"
    },
    "hint": {
      "default": "RoomPinAutomationData.pinMsgId",
      "i18key": "automation.event.field.event.data.pinMsgId.hint"
    },
    "sourceField": "pinMsgId"
  },
  {
    "path": "event.data.pinTime",
    "tsType": "number",
    "kind": "number",
    "optional": false,
    "label": {
      "default": "Pin Time",
      "i18key": "automation.event.field.event.data.pinTime.label"
    },
    "hint": {
      "default": "RoomPinAutomationData.pinTime",
      "i18key": "automation.event.field.event.data.pinTime.hint"
    },
    "sourceField": "pinTime"
  },
  {
    "path": "event.data.pinnedMethod",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Pinned Method",
      "i18key": "automation.event.field.event.data.pinnedMethod.label"
    },
    "hint": {
      "default": "RoomPinAutomationData.pinnedMethod",
      "i18key": "automation.event.field.event.data.pinnedMethod.hint"
    },
    "sourceField": "pinnedMethod"
  }
] as const;

export const NEUTRAL_DATA_FIELDS_ROOM_AUTOMATION_DATA = [
  {
    "path": "event.data.content",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Content",
      "i18key": "automation.event.field.event.data.content.label"
    },
    "hint": {
      "default": "RoomAutomationData.content",
      "i18key": "automation.event.field.event.data.content.hint"
    },
    "sourceField": "content"
  },
  {
    "path": "event.data.iconUrl",
    "tsType": "string | null",
    "kind": "string",
    "optional": true,
    "label": {
      "default": "Icon Url",
      "i18key": "automation.event.field.event.data.iconUrl.label"
    },
    "hint": {
      "default": "RoomAutomationData.iconUrl",
      "i18key": "automation.event.field.event.data.iconUrl.hint"
    },
    "sourceField": "iconUrl"
  },
  {
    "path": "event.data.isHistory",
    "tsType": "boolean",
    "kind": "boolean",
    "optional": false,
    "label": {
      "default": "Is History",
      "i18key": "automation.event.field.event.data.isHistory.label"
    },
    "hint": {
      "default": "RoomAutomationData.isHistory",
      "i18key": "automation.event.field.event.data.isHistory.hint"
    },
    "sourceField": "isHistory"
  },
  {
    "path": "event.data.isWelcome",
    "tsType": "boolean",
    "kind": "boolean",
    "optional": false,
    "label": {
      "default": "Is Welcome",
      "i18key": "automation.event.field.event.data.isWelcome.label"
    },
    "hint": {
      "default": "RoomAutomationData.isWelcome",
      "i18key": "automation.event.field.event.data.isWelcome.hint"
    },
    "sourceField": "isWelcome"
  },
  {
    "path": "event.data.method",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Method",
      "i18key": "automation.event.field.event.data.method.label"
    },
    "hint": {
      "default": "RoomAutomationData.method",
      "i18key": "automation.event.field.event.data.method.hint"
    },
    "sourceField": "method"
  },
  {
    "path": "event.data.msgId",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Msg Id",
      "i18key": "automation.event.field.event.data.msgId.label"
    },
    "hint": {
      "default": "RoomAutomationData.msgId",
      "i18key": "automation.event.field.event.data.msgId.hint"
    },
    "sourceField": "msgId"
  },
  {
    "path": "event.data.scene",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Scene",
      "i18key": "automation.event.field.event.data.scene.label"
    },
    "hint": {
      "default": "RoomAutomationData.scene",
      "i18key": "automation.event.field.event.data.scene.hint"
    },
    "sourceField": "scene"
  },
  {
    "path": "event.data.schema",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Schema",
      "i18key": "automation.event.field.event.data.schema.label"
    },
    "hint": {
      "default": "RoomAutomationData.schema",
      "i18key": "automation.event.field.event.data.schema.hint"
    },
    "sourceField": "schema"
  },
  {
    "path": "event.data.showDurationMs",
    "tsType": "number",
    "kind": "number",
    "optional": false,
    "label": {
      "default": "Show Duration Ms",
      "i18key": "automation.event.field.event.data.showDurationMs.label"
    },
    "hint": {
      "default": "RoomAutomationData.showDurationMs",
      "i18key": "automation.event.field.event.data.showDurationMs.hint"
    },
    "sourceField": "showDurationMs"
  },
  {
    "path": "event.data.signature",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Signature",
      "i18key": "automation.event.field.event.data.signature.label"
    },
    "hint": {
      "default": "RoomAutomationData.signature",
      "i18key": "automation.event.field.event.data.signature.hint"
    },
    "sourceField": "signature"
  },
  {
    "path": "event.data.signatureVersion",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Signature Version",
      "i18key": "automation.event.field.event.data.signatureVersion.label"
    },
    "hint": {
      "default": "RoomAutomationData.signatureVersion",
      "i18key": "automation.event.field.event.data.signatureVersion.hint"
    },
    "sourceField": "signatureVersion"
  },
  {
    "path": "event.data.source",
    "tsType": "number",
    "kind": "number",
    "optional": false,
    "label": {
      "default": "Source",
      "i18key": "automation.event.field.event.data.source.label"
    },
    "hint": {
      "default": "RoomAutomationData.source",
      "i18key": "automation.event.field.event.data.source.hint"
    },
    "sourceField": "source"
  },
  {
    "path": "event.data.subScene",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Sub Scene",
      "i18key": "automation.event.field.event.data.subScene.label"
    },
    "hint": {
      "default": "RoomAutomationData.subScene",
      "i18key": "automation.event.field.event.data.subScene.hint"
    },
    "sourceField": "subScene"
  },
  {
    "path": "event.data.supportLandscape",
    "tsType": "boolean",
    "kind": "boolean",
    "optional": false,
    "label": {
      "default": "Support Landscape",
      "i18key": "automation.event.field.event.data.supportLandscape.label"
    },
    "hint": {
      "default": "RoomAutomationData.supportLandscape",
      "i18key": "automation.event.field.event.data.supportLandscape.hint"
    },
    "sourceField": "supportLandscape"
  }
] as const;

export const NEUTRAL_DATA_FIELDS_BANNER_AUTOMATION_DATA = [
  {
    "path": "event.data.describe",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Describe",
      "i18key": "automation.event.field.event.data.describe.label"
    },
    "hint": {
      "default": "BannerAutomationData.describe",
      "i18key": "automation.event.field.event.data.describe.hint"
    },
    "sourceField": "describe"
  },
  {
    "path": "event.data.displayText",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Display Text",
      "i18key": "automation.event.field.event.data.displayText.label"
    },
    "hint": {
      "default": "BannerAutomationData.displayText",
      "i18key": "automation.event.field.event.data.displayText.hint"
    },
    "sourceField": "displayText"
  },
  {
    "path": "event.data.isHistory",
    "tsType": "boolean",
    "kind": "boolean",
    "optional": false,
    "label": {
      "default": "Is History",
      "i18key": "automation.event.field.event.data.isHistory.label"
    },
    "hint": {
      "default": "BannerAutomationData.isHistory",
      "i18key": "automation.event.field.event.data.isHistory.hint"
    },
    "sourceField": "isHistory"
  },
  {
    "path": "event.data.method",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Method",
      "i18key": "automation.event.field.event.data.method.label"
    },
    "hint": {
      "default": "BannerAutomationData.method",
      "i18key": "automation.event.field.event.data.method.hint"
    },
    "sourceField": "method"
  },
  {
    "path": "event.data.msgId",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Msg Id",
      "i18key": "automation.event.field.event.data.msgId.label"
    },
    "hint": {
      "default": "BannerAutomationData.msgId",
      "i18key": "automation.event.field.event.data.msgId.hint"
    },
    "sourceField": "msgId"
  }
] as const;

export const NEUTRAL_DATA_FIELDS_GOAL_UPDATE_AUTOMATION_DATA = [
  {
    "path": "event.data.contributeCount",
    "tsType": "number",
    "kind": "number",
    "optional": false,
    "label": {
      "default": "Contribute Count",
      "i18key": "automation.event.field.event.data.contributeCount.label"
    },
    "hint": {
      "default": "GoalUpdateAutomationData.contributeCount",
      "i18key": "automation.event.field.event.data.contributeCount.hint"
    },
    "sourceField": "contributeCount"
  },
  {
    "path": "event.data.contributeScore",
    "tsType": "number",
    "kind": "number",
    "optional": false,
    "label": {
      "default": "Contribute Score",
      "i18key": "automation.event.field.event.data.contributeScore.label"
    },
    "hint": {
      "default": "GoalUpdateAutomationData.contributeScore",
      "i18key": "automation.event.field.event.data.contributeScore.hint"
    },
    "sourceField": "contributeScore"
  },
  {
    "path": "event.data.contributeSubgoal",
    "tsType": "{ \"giftDiamondCount\": number; \"giftName\": string; \"id\": number; \"idStr\": string; \"progress\": number; \"recommendedHeader\": string; \"recommendedText\": string; \"subgoalType\": number; \"target\": number } | null",
    "kind": "object",
    "optional": true,
    "label": {
      "default": "Contribute Subgoal",
      "i18key": "automation.event.field.event.data.contributeSubgoal.label"
    },
    "hint": {
      "default": "GoalUpdateAutomationData.contributeSubgoal",
      "i18key": "automation.event.field.event.data.contributeSubgoal.hint"
    },
    "sourceField": "contributeSubgoal"
  },
  {
    "path": "event.data.contributorAvatarUrl",
    "tsType": "string | null",
    "kind": "string",
    "optional": true,
    "label": {
      "default": "Contributor Avatar Url",
      "i18key": "automation.event.field.event.data.contributorAvatarUrl.label"
    },
    "hint": {
      "default": "GoalUpdateAutomationData.contributorAvatarUrl",
      "i18key": "automation.event.field.event.data.contributorAvatarUrl.hint"
    },
    "sourceField": "contributorAvatarUrl"
  },
  {
    "path": "event.data.contributorDisplayId",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Contributor Display Id",
      "i18key": "automation.event.field.event.data.contributorDisplayId.label"
    },
    "hint": {
      "default": "GoalUpdateAutomationData.contributorDisplayId",
      "i18key": "automation.event.field.event.data.contributorDisplayId.hint"
    },
    "sourceField": "contributorDisplayId"
  },
  {
    "path": "event.data.contributorId",
    "tsType": "number",
    "kind": "number",
    "optional": false,
    "label": {
      "default": "Contributor Id",
      "i18key": "automation.event.field.event.data.contributorId.label"
    },
    "hint": {
      "default": "GoalUpdateAutomationData.contributorId",
      "i18key": "automation.event.field.event.data.contributorId.hint"
    },
    "sourceField": "contributorId"
  },
  {
    "path": "event.data.contributorIdStr",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Contributor Id Str",
      "i18key": "automation.event.field.event.data.contributorIdStr.label"
    },
    "hint": {
      "default": "GoalUpdateAutomationData.contributorIdStr",
      "i18key": "automation.event.field.event.data.contributorIdStr.hint"
    },
    "sourceField": "contributorIdStr"
  },
  {
    "path": "event.data.giftRepeatCount",
    "tsType": "number",
    "kind": "number",
    "optional": false,
    "label": {
      "default": "Gift Repeat Count",
      "i18key": "automation.event.field.event.data.giftRepeatCount.label"
    },
    "hint": {
      "default": "GoalUpdateAutomationData.giftRepeatCount",
      "i18key": "automation.event.field.event.data.giftRepeatCount.hint"
    },
    "sourceField": "giftRepeatCount"
  },
  {
    "path": "event.data.goalDescription",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Goal Description",
      "i18key": "automation.event.field.event.data.goalDescription.label"
    },
    "hint": {
      "default": "GoalUpdateAutomationData.goalDescription",
      "i18key": "automation.event.field.event.data.goalDescription.hint"
    },
    "sourceField": "goalDescription"
  },
  {
    "path": "event.data.goalExtra",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Goal Extra",
      "i18key": "automation.event.field.event.data.goalExtra.label"
    },
    "hint": {
      "default": "GoalUpdateAutomationData.goalExtra",
      "i18key": "automation.event.field.event.data.goalExtra.hint"
    },
    "sourceField": "goalExtra"
  },
  {
    "path": "event.data.goalId",
    "tsType": "number",
    "kind": "number",
    "optional": false,
    "label": {
      "default": "Goal Id",
      "i18key": "automation.event.field.event.data.goalId.label"
    },
    "hint": {
      "default": "GoalUpdateAutomationData.goalId",
      "i18key": "automation.event.field.event.data.goalId.hint"
    },
    "sourceField": "goalId"
  },
  {
    "path": "event.data.goalIdStr",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Goal Id Str",
      "i18key": "automation.event.field.event.data.goalIdStr.label"
    },
    "hint": {
      "default": "GoalUpdateAutomationData.goalIdStr",
      "i18key": "automation.event.field.event.data.goalIdStr.hint"
    },
    "sourceField": "goalIdStr"
  },
  {
    "path": "event.data.goalStatus",
    "tsType": "number",
    "kind": "number",
    "optional": false,
    "label": {
      "default": "Goal Status",
      "i18key": "automation.event.field.event.data.goalStatus.label"
    },
    "hint": {
      "default": "GoalUpdateAutomationData.goalStatus",
      "i18key": "automation.event.field.event.data.goalStatus.hint"
    },
    "sourceField": "goalStatus"
  },
  {
    "path": "event.data.goalType",
    "tsType": "number",
    "kind": "number",
    "optional": false,
    "label": {
      "default": "Goal Type",
      "i18key": "automation.event.field.event.data.goalType.label"
    },
    "hint": {
      "default": "GoalUpdateAutomationData.goalType",
      "i18key": "automation.event.field.event.data.goalType.hint"
    },
    "sourceField": "goalType"
  },
  {
    "path": "event.data.indicatorKey",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Indicator Key",
      "i18key": "automation.event.field.event.data.indicatorKey.label"
    },
    "hint": {
      "default": "GoalUpdateAutomationData.indicatorKey",
      "i18key": "automation.event.field.event.data.indicatorKey.hint"
    },
    "sourceField": "indicatorKey"
  },
  {
    "path": "event.data.indicatorOp",
    "tsType": "number",
    "kind": "number",
    "optional": false,
    "label": {
      "default": "Indicator Op",
      "i18key": "automation.event.field.event.data.indicatorOp.label"
    },
    "hint": {
      "default": "GoalUpdateAutomationData.indicatorOp",
      "i18key": "automation.event.field.event.data.indicatorOp.hint"
    },
    "sourceField": "indicatorOp"
  },
  {
    "path": "event.data.isHistory",
    "tsType": "boolean",
    "kind": "boolean",
    "optional": false,
    "label": {
      "default": "Is History",
      "i18key": "automation.event.field.event.data.isHistory.label"
    },
    "hint": {
      "default": "GoalUpdateAutomationData.isHistory",
      "i18key": "automation.event.field.event.data.isHistory.hint"
    },
    "sourceField": "isHistory"
  },
  {
    "path": "event.data.method",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Method",
      "i18key": "automation.event.field.event.data.method.label"
    },
    "hint": {
      "default": "GoalUpdateAutomationData.method",
      "i18key": "automation.event.field.event.data.method.hint"
    },
    "sourceField": "method"
  },
  {
    "path": "event.data.msgId",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Msg Id",
      "i18key": "automation.event.field.event.data.msgId.label"
    },
    "hint": {
      "default": "GoalUpdateAutomationData.msgId",
      "i18key": "automation.event.field.event.data.msgId.hint"
    },
    "sourceField": "msgId"
  },
  {
    "path": "event.data.pinInfo",
    "tsType": "{ \"pin\": boolean; \"pinEndTime\": number; \"subGoalId\": number; \"subGoalIdStr\": string; \"unpin\": boolean } | null",
    "kind": "object",
    "optional": true,
    "label": {
      "default": "Pin Info",
      "i18key": "automation.event.field.event.data.pinInfo.label"
    },
    "hint": {
      "default": "GoalUpdateAutomationData.pinInfo",
      "i18key": "automation.event.field.event.data.pinInfo.hint"
    },
    "sourceField": "pinInfo"
  },
  {
    "path": "event.data.statsTotalCoins",
    "tsType": "number",
    "kind": "number",
    "optional": false,
    "label": {
      "default": "Stats Total Coins",
      "i18key": "automation.event.field.event.data.statsTotalCoins.label"
    },
    "hint": {
      "default": "GoalUpdateAutomationData.statsTotalCoins",
      "i18key": "automation.event.field.event.data.statsTotalCoins.hint"
    },
    "sourceField": "statsTotalCoins"
  },
  {
    "path": "event.data.statsTotalContributor",
    "tsType": "number",
    "kind": "number",
    "optional": false,
    "label": {
      "default": "Stats Total Contributor",
      "i18key": "automation.event.field.event.data.statsTotalContributor.label"
    },
    "hint": {
      "default": "GoalUpdateAutomationData.statsTotalContributor",
      "i18key": "automation.event.field.event.data.statsTotalContributor.hint"
    },
    "sourceField": "statsTotalContributor"
  },
  {
    "path": "event.data.subGoals",
    "tsType": "{ \"giftDiamondCount\": number; \"giftName\": string; \"id\": number; \"idStr\": string; \"progress\": number; \"recommendedHeader\": string; \"recommendedText\": string; \"subgoalType\": number; \"target\": number }[]",
    "kind": "array",
    "optional": true,
    "label": {
      "default": "Sub Goals",
      "i18key": "automation.event.field.event.data.subGoals.label"
    },
    "hint": {
      "default": "GoalUpdateAutomationData.subGoals",
      "i18key": "automation.event.field.event.data.subGoals.hint"
    },
    "sourceField": "subGoals"
  },
  {
    "path": "event.data.updateSource",
    "tsType": "number",
    "kind": "number",
    "optional": false,
    "label": {
      "default": "Update Source",
      "i18key": "automation.event.field.event.data.updateSource.label"
    },
    "hint": {
      "default": "GoalUpdateAutomationData.updateSource",
      "i18key": "automation.event.field.event.data.updateSource.hint"
    },
    "sourceField": "updateSource"
  }
] as const;

export const NEUTRAL_DATA_FIELDS_LINK_MIC_AUTOMATION_DATA = [
  {
    "path": "event.data.anchorLinkmicId",
    "tsType": "number",
    "kind": "number",
    "optional": false,
    "label": {
      "default": "Anchor Linkmic Id",
      "i18key": "automation.event.field.event.data.anchorLinkmicId.label"
    },
    "hint": {
      "default": "LinkMicAutomationData.anchorLinkmicId",
      "i18key": "automation.event.field.event.data.anchorLinkmicId.hint"
    },
    "sourceField": "anchorLinkmicId"
  },
  {
    "path": "event.data.anchorLinkmicIdStr",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Anchor Linkmic Id Str",
      "i18key": "automation.event.field.event.data.anchorLinkmicIdStr.label"
    },
    "hint": {
      "default": "LinkMicAutomationData.anchorLinkmicIdStr",
      "i18key": "automation.event.field.event.data.anchorLinkmicIdStr.hint"
    },
    "sourceField": "anchorLinkmicIdStr"
  },
  {
    "path": "event.data.answer",
    "tsType": "number",
    "kind": "number",
    "optional": false,
    "label": {
      "default": "Answer",
      "i18key": "automation.event.field.event.data.answer.label"
    },
    "hint": {
      "default": "LinkMicAutomationData.answer",
      "i18key": "automation.event.field.event.data.answer.hint"
    },
    "sourceField": "answer"
  },
  {
    "path": "event.data.channelId",
    "tsType": "number",
    "kind": "number",
    "optional": false,
    "label": {
      "default": "Channel Id",
      "i18key": "automation.event.field.event.data.channelId.label"
    },
    "hint": {
      "default": "LinkMicAutomationData.channelId",
      "i18key": "automation.event.field.event.data.channelId.hint"
    },
    "sourceField": "channelId"
  },
  {
    "path": "event.data.confluenceType",
    "tsType": "number",
    "kind": "number",
    "optional": false,
    "label": {
      "default": "Confluence Type",
      "i18key": "automation.event.field.event.data.confluenceType.label"
    },
    "hint": {
      "default": "LinkMicAutomationData.confluenceType",
      "i18key": "automation.event.field.event.data.confluenceType.hint"
    },
    "sourceField": "confluenceType"
  },
  {
    "path": "event.data.dimension",
    "tsType": "number",
    "kind": "number",
    "optional": false,
    "label": {
      "default": "Dimension",
      "i18key": "automation.event.field.event.data.dimension.label"
    },
    "hint": {
      "default": "LinkMicAutomationData.dimension",
      "i18key": "automation.event.field.event.data.dimension.hint"
    },
    "sourceField": "dimension"
  },
  {
    "path": "event.data.duration",
    "tsType": "number",
    "kind": "number",
    "optional": false,
    "label": {
      "default": "Duration",
      "i18key": "automation.event.field.event.data.duration.label"
    },
    "hint": {
      "default": "LinkMicAutomationData.duration",
      "i18key": "automation.event.field.event.data.duration.hint"
    },
    "sourceField": "duration"
  },
  {
    "path": "event.data.fanTicket",
    "tsType": "number",
    "kind": "number",
    "optional": false,
    "label": {
      "default": "Fan Ticket",
      "i18key": "automation.event.field.event.data.fanTicket.label"
    },
    "hint": {
      "default": "LinkMicAutomationData.fanTicket",
      "i18key": "automation.event.field.event.data.fanTicket.hint"
    },
    "sourceField": "fanTicket"
  },
  {
    "path": "event.data.fanTicketIconType",
    "tsType": "number",
    "kind": "number",
    "optional": false,
    "label": {
      "default": "Fan Ticket Icon Type",
      "i18key": "automation.event.field.event.data.fanTicketIconType.label"
    },
    "hint": {
      "default": "LinkMicAutomationData.fanTicketIconType",
      "i18key": "automation.event.field.event.data.fanTicketIconType.hint"
    },
    "sourceField": "fanTicketIconType"
  },
  {
    "path": "event.data.fromRoomId",
    "tsType": "number",
    "kind": "number",
    "optional": false,
    "label": {
      "default": "From Room Id",
      "i18key": "automation.event.field.event.data.fromRoomId.label"
    },
    "hint": {
      "default": "LinkMicAutomationData.fromRoomId",
      "i18key": "automation.event.field.event.data.fromRoomId.hint"
    },
    "sourceField": "fromRoomId"
  },
  {
    "path": "event.data.fromUserId",
    "tsType": "number",
    "kind": "number",
    "optional": false,
    "label": {
      "default": "From User Id",
      "i18key": "automation.event.field.event.data.fromUserId.label"
    },
    "hint": {
      "default": "LinkMicAutomationData.fromUserId",
      "i18key": "automation.event.field.event.data.fromUserId.hint"
    },
    "sourceField": "fromUserId"
  },
  {
    "path": "event.data.inviteType",
    "tsType": "number",
    "kind": "number",
    "optional": false,
    "label": {
      "default": "Invite Type",
      "i18key": "automation.event.field.event.data.inviteType.label"
    },
    "hint": {
      "default": "LinkMicAutomationData.inviteType",
      "i18key": "automation.event.field.event.data.inviteType.hint"
    },
    "sourceField": "inviteType"
  },
  {
    "path": "event.data.inviteUid",
    "tsType": "number",
    "kind": "number",
    "optional": false,
    "label": {
      "default": "Invite Uid",
      "i18key": "automation.event.field.event.data.inviteUid.label"
    },
    "hint": {
      "default": "LinkMicAutomationData.inviteUid",
      "i18key": "automation.event.field.event.data.inviteUid.hint"
    },
    "sourceField": "inviteUid"
  },
  {
    "path": "event.data.isHistory",
    "tsType": "boolean",
    "kind": "boolean",
    "optional": false,
    "label": {
      "default": "Is History",
      "i18key": "automation.event.field.event.data.isHistory.label"
    },
    "hint": {
      "default": "LinkMicAutomationData.isHistory",
      "i18key": "automation.event.field.event.data.isHistory.hint"
    },
    "sourceField": "isHistory"
  },
  {
    "path": "event.data.layout",
    "tsType": "number",
    "kind": "number",
    "optional": false,
    "label": {
      "default": "Layout",
      "i18key": "automation.event.field.event.data.layout.label"
    },
    "hint": {
      "default": "LinkMicAutomationData.layout",
      "i18key": "automation.event.field.event.data.layout.hint"
    },
    "sourceField": "layout"
  },
  {
    "path": "event.data.linkedUsers",
    "tsType": "{ \"avatarUrl\": string | null; \"isModerator\": boolean | null; \"isSubscriber\": boolean | null; \"nickname\": string; \"secUid\": string; \"uniqueId\": string; \"userId\": string | null }[]",
    "kind": "array",
    "optional": true,
    "label": {
      "default": "Linked Users",
      "i18key": "automation.event.field.event.data.linkedUsers.label"
    },
    "hint": {
      "default": "LinkMicAutomationData.linkedUsers",
      "i18key": "automation.event.field.event.data.linkedUsers.hint"
    },
    "sourceField": "linkedUsers"
  },
  {
    "path": "event.data.linkmicLayout",
    "tsType": "number",
    "kind": "number",
    "optional": false,
    "label": {
      "default": "Linkmic Layout",
      "i18key": "automation.event.field.event.data.linkmicLayout.label"
    },
    "hint": {
      "default": "LinkMicAutomationData.linkmicLayout",
      "i18key": "automation.event.field.event.data.linkmicLayout.hint"
    },
    "sourceField": "linkmicLayout"
  },
  {
    "path": "event.data.matchType",
    "tsType": "number",
    "kind": "number",
    "optional": false,
    "label": {
      "default": "Match Type",
      "i18key": "automation.event.field.event.data.matchType.label"
    },
    "hint": {
      "default": "LinkMicAutomationData.matchType",
      "i18key": "automation.event.field.event.data.matchType.hint"
    },
    "sourceField": "matchType"
  },
  {
    "path": "event.data.messageType",
    "tsType": "number",
    "kind": "number",
    "optional": false,
    "label": {
      "default": "Message Type",
      "i18key": "automation.event.field.event.data.messageType.label"
    },
    "hint": {
      "default": "LinkMicAutomationData.messageType",
      "i18key": "automation.event.field.event.data.messageType.hint"
    },
    "sourceField": "messageType"
  },
  {
    "path": "event.data.method",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Method",
      "i18key": "automation.event.field.event.data.method.label"
    },
    "hint": {
      "default": "LinkMicAutomationData.method",
      "i18key": "automation.event.field.event.data.method.hint"
    },
    "sourceField": "method"
  },
  {
    "path": "event.data.msgId",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Msg Id",
      "i18key": "automation.event.field.event.data.msgId.label"
    },
    "hint": {
      "default": "LinkMicAutomationData.msgId",
      "i18key": "automation.event.field.event.data.msgId.hint"
    },
    "sourceField": "msgId"
  },
  {
    "path": "event.data.prompts",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Prompts",
      "i18key": "automation.event.field.event.data.prompts.label"
    },
    "hint": {
      "default": "LinkMicAutomationData.prompts",
      "i18key": "automation.event.field.event.data.prompts.hint"
    },
    "sourceField": "prompts"
  },
  {
    "path": "event.data.replyPrompts",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Reply Prompts",
      "i18key": "automation.event.field.event.data.replyPrompts.label"
    },
    "hint": {
      "default": "LinkMicAutomationData.replyPrompts",
      "i18key": "automation.event.field.event.data.replyPrompts.hint"
    },
    "sourceField": "replyPrompts"
  },
  {
    "path": "event.data.replyType",
    "tsType": "number",
    "kind": "number",
    "optional": false,
    "label": {
      "default": "Reply Type",
      "i18key": "automation.event.field.event.data.replyType.label"
    },
    "hint": {
      "default": "LinkMicAutomationData.replyType",
      "i18key": "automation.event.field.event.data.replyType.hint"
    },
    "sourceField": "replyType"
  },
  {
    "path": "event.data.rivalAnchorId",
    "tsType": "number",
    "kind": "number",
    "optional": false,
    "label": {
      "default": "Rival Anchor Id",
      "i18key": "automation.event.field.event.data.rivalAnchorId.label"
    },
    "hint": {
      "default": "LinkMicAutomationData.rivalAnchorId",
      "i18key": "automation.event.field.event.data.rivalAnchorId.hint"
    },
    "sourceField": "rivalAnchorId"
  },
  {
    "path": "event.data.rivalLinkmicId",
    "tsType": "number",
    "kind": "number",
    "optional": false,
    "label": {
      "default": "Rival Linkmic Id",
      "i18key": "automation.event.field.event.data.rivalLinkmicId.label"
    },
    "hint": {
      "default": "LinkMicAutomationData.rivalLinkmicId",
      "i18key": "automation.event.field.event.data.rivalLinkmicId.hint"
    },
    "sourceField": "rivalLinkmicId"
  },
  {
    "path": "event.data.rivalLinkmicIdStr",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Rival Linkmic Id Str",
      "i18key": "automation.event.field.event.data.rivalLinkmicIdStr.label"
    },
    "hint": {
      "default": "LinkMicAutomationData.rivalLinkmicIdStr",
      "i18key": "automation.event.field.event.data.rivalLinkmicIdStr.hint"
    },
    "sourceField": "rivalLinkmicIdStr"
  },
  {
    "path": "event.data.scene",
    "tsType": "number",
    "kind": "number",
    "optional": false,
    "label": {
      "default": "Scene",
      "i18key": "automation.event.field.event.data.scene.label"
    },
    "hint": {
      "default": "LinkMicAutomationData.scene",
      "i18key": "automation.event.field.event.data.scene.hint"
    },
    "sourceField": "scene"
  },
  {
    "path": "event.data.secApplyUid",
    "tsType": "number",
    "kind": "number",
    "optional": false,
    "label": {
      "default": "Sec Apply Uid",
      "i18key": "automation.event.field.event.data.secApplyUid.label"
    },
    "hint": {
      "default": "LinkMicAutomationData.secApplyUid",
      "i18key": "automation.event.field.event.data.secApplyUid.hint"
    },
    "sourceField": "secApplyUid"
  },
  {
    "path": "event.data.secFromUserId",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Sec From User Id",
      "i18key": "automation.event.field.event.data.secFromUserId.label"
    },
    "hint": {
      "default": "LinkMicAutomationData.secFromUserId",
      "i18key": "automation.event.field.event.data.secFromUserId.hint"
    },
    "sourceField": "secFromUserId"
  },
  {
    "path": "event.data.secInviteUid",
    "tsType": "number",
    "kind": "number",
    "optional": false,
    "label": {
      "default": "Sec Invite Uid",
      "i18key": "automation.event.field.event.data.secInviteUid.label"
    },
    "hint": {
      "default": "LinkMicAutomationData.secInviteUid",
      "i18key": "automation.event.field.event.data.secInviteUid.hint"
    },
    "sourceField": "secInviteUid"
  },
  {
    "path": "event.data.secToUserId",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Sec To User Id",
      "i18key": "automation.event.field.event.data.secToUserId.label"
    },
    "hint": {
      "default": "LinkMicAutomationData.secToUserId",
      "i18key": "automation.event.field.event.data.secToUserId.hint"
    },
    "sourceField": "secToUserId"
  },
  {
    "path": "event.data.showPopup",
    "tsType": "boolean",
    "kind": "boolean",
    "optional": false,
    "label": {
      "default": "Show Popup",
      "i18key": "automation.event.field.event.data.showPopup.label"
    },
    "hint": {
      "default": "LinkMicAutomationData.showPopup",
      "i18key": "automation.event.field.event.data.showPopup.hint"
    },
    "sourceField": "showPopup"
  },
  {
    "path": "event.data.startTime",
    "tsType": "number",
    "kind": "number",
    "optional": false,
    "label": {
      "default": "Start Time",
      "i18key": "automation.event.field.event.data.startTime.label"
    },
    "hint": {
      "default": "LinkMicAutomationData.startTime",
      "i18key": "automation.event.field.event.data.startTime.hint"
    },
    "sourceField": "startTime"
  },
  {
    "path": "event.data.startTimeMs",
    "tsType": "number",
    "kind": "number",
    "optional": false,
    "label": {
      "default": "Start Time Ms",
      "i18key": "automation.event.field.event.data.startTimeMs.label"
    },
    "hint": {
      "default": "LinkMicAutomationData.startTimeMs",
      "i18key": "automation.event.field.event.data.startTimeMs.hint"
    },
    "sourceField": "startTimeMs"
  },
  {
    "path": "event.data.subType",
    "tsType": "number",
    "kind": "number",
    "optional": false,
    "label": {
      "default": "Sub Type",
      "i18key": "automation.event.field.event.data.subType.label"
    },
    "hint": {
      "default": "LinkMicAutomationData.subType",
      "i18key": "automation.event.field.event.data.subType.hint"
    },
    "sourceField": "subType"
  },
  {
    "path": "event.data.theme",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Theme",
      "i18key": "automation.event.field.event.data.theme.label"
    },
    "hint": {
      "default": "LinkMicAutomationData.theme",
      "i18key": "automation.event.field.event.data.theme.hint"
    },
    "sourceField": "theme"
  },
  {
    "path": "event.data.tips",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Tips",
      "i18key": "automation.event.field.event.data.tips.label"
    },
    "hint": {
      "default": "LinkMicAutomationData.tips",
      "i18key": "automation.event.field.event.data.tips.hint"
    },
    "sourceField": "tips"
  },
  {
    "path": "event.data.toUserId",
    "tsType": "number",
    "kind": "number",
    "optional": false,
    "label": {
      "default": "To User Id",
      "i18key": "automation.event.field.event.data.toUserId.label"
    },
    "hint": {
      "default": "LinkMicAutomationData.toUserId",
      "i18key": "automation.event.field.event.data.toUserId.hint"
    },
    "sourceField": "toUserId"
  },
  {
    "path": "event.data.totalLinkmicFanTicket",
    "tsType": "number",
    "kind": "number",
    "optional": false,
    "label": {
      "default": "Total Linkmic Fan Ticket",
      "i18key": "automation.event.field.event.data.totalLinkmicFanTicket.label"
    },
    "hint": {
      "default": "LinkMicAutomationData.totalLinkmicFanTicket",
      "i18key": "automation.event.field.event.data.totalLinkmicFanTicket.hint"
    },
    "sourceField": "totalLinkmicFanTicket"
  },
  {
    "path": "event.data.userId",
    "tsType": "number",
    "kind": "number",
    "optional": false,
    "label": {
      "default": "User Id",
      "i18key": "automation.event.field.event.data.userId.label"
    },
    "hint": {
      "default": "LinkMicAutomationData.userId",
      "i18key": "automation.event.field.event.data.userId.hint"
    },
    "sourceField": "userId"
  },
  {
    "path": "event.data.vendor",
    "tsType": "number",
    "kind": "number",
    "optional": false,
    "label": {
      "default": "Vendor",
      "i18key": "automation.event.field.event.data.vendor.label"
    },
    "hint": {
      "default": "LinkMicAutomationData.vendor",
      "i18key": "automation.event.field.event.data.vendor.hint"
    },
    "sourceField": "vendor"
  },
  {
    "path": "event.data.win",
    "tsType": "boolean",
    "kind": "boolean",
    "optional": false,
    "label": {
      "default": "Win",
      "i18key": "automation.event.field.event.data.win.label"
    },
    "hint": {
      "default": "LinkMicAutomationData.win",
      "i18key": "automation.event.field.event.data.win.hint"
    },
    "sourceField": "win"
  }
] as const;

export const DATA_FIELDS_POINTS_AWARDED_AUTOMATION_DATA = [
  {
    "path": "event.data.currencyName",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Currency Name",
      "i18key": "automation.event.field.event.data.currencyName.label"
    },
    "hint": {
      "default": "PointsAwardedAutomationData.currencyName",
      "i18key": "automation.event.field.event.data.currencyName.hint"
    },
    "sourceField": "currencyName"
  },
  {
    "path": "event.data.delta",
    "tsType": "number",
    "kind": "number",
    "optional": false,
    "label": {
      "default": "Delta",
      "i18key": "automation.event.field.event.data.delta.label"
    },
    "hint": {
      "default": "PointsAwardedAutomationData.delta",
      "i18key": "automation.event.field.event.data.delta.hint"
    },
    "sourceField": "delta"
  },
  {
    "path": "event.data.level",
    "tsType": "number",
    "kind": "number",
    "optional": false,
    "label": {
      "default": "Level",
      "i18key": "automation.event.field.event.data.level.label"
    },
    "hint": {
      "default": "PointsAwardedAutomationData.level",
      "i18key": "automation.event.field.event.data.level.hint"
    },
    "sourceField": "level"
  },
  {
    "path": "event.data.reason",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Reason",
      "i18key": "automation.event.field.event.data.reason.label"
    },
    "hint": {
      "default": "PointsAwardedAutomationData.reason",
      "i18key": "automation.event.field.event.data.reason.hint"
    },
    "sourceField": "reason"
  },
  {
    "path": "event.data.totalPoints",
    "tsType": "number",
    "kind": "number",
    "optional": false,
    "label": {
      "default": "Total Points",
      "i18key": "automation.event.field.event.data.totalPoints.label"
    },
    "hint": {
      "default": "PointsAwardedAutomationData.totalPoints",
      "i18key": "automation.event.field.event.data.totalPoints.hint"
    },
    "sourceField": "totalPoints"
  },
  {
    "path": "event.data.uniqueId",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Unique Id",
      "i18key": "automation.event.field.event.data.uniqueId.label"
    },
    "hint": {
      "default": "PointsAwardedAutomationData.uniqueId",
      "i18key": "automation.event.field.event.data.uniqueId.hint"
    },
    "sourceField": "uniqueId"
  }
] as const;

export const DATA_FIELDS_PLUGIN_EMIT_AUTOMATION_DATA = [
  {
    "path": "event.data.depth",
    "tsType": "number",
    "kind": "number",
    "optional": false,
    "label": {
      "default": "Depth",
      "i18key": "automation.event.field.event.data.depth.label"
    },
    "hint": {
      "default": "PluginEmitAutomationData.depth",
      "i18key": "automation.event.field.event.data.depth.hint"
    },
    "sourceField": "depth"
  },
  {
    "path": "event.data.emitType",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Emit Type",
      "i18key": "automation.event.field.event.data.emitType.label"
    },
    "hint": {
      "default": "PluginEmitAutomationData.emitType",
      "i18key": "automation.event.field.event.data.emitType.hint"
    },
    "sourceField": "emitType"
  },
  {
    "path": "event.data.payload",
    "tsType": "JsonValue",
    "kind": "unknown",
    "optional": false,
    "label": {
      "default": "Payload",
      "i18key": "automation.event.field.event.data.payload.label"
    },
    "hint": {
      "default": "PluginEmitAutomationData.payload",
      "i18key": "automation.event.field.event.data.payload.hint"
    },
    "sourceField": "payload"
  }
] as const;

export const DATA_FIELDS_COMPETITION_AUTOMATION_DATA = [
  {
    "path": "event.data.actionId",
    "tsType": "string | null",
    "kind": "string",
    "optional": true,
    "label": {
      "default": "Action Id",
      "i18key": "automation.event.field.event.data.actionId.label"
    },
    "hint": {
      "default": "CompetitionAutomationData.actionId",
      "i18key": "automation.event.field.event.data.actionId.hint"
    },
    "sourceField": "actionId"
  },
  {
    "path": "event.data.actionStatus",
    "tsType": "\"pending\" | \"running\" | \"completed\" | \"failed\" | \"uncertain\" | null",
    "kind": "string",
    "optional": true,
    "label": {
      "default": "Action Status",
      "i18key": "automation.event.field.event.data.actionStatus.label"
    },
    "hint": {
      "default": "CompetitionAutomationData.actionStatus",
      "i18key": "automation.event.field.event.data.actionStatus.hint"
    },
    "sourceField": "actionStatus"
  },
  {
    "path": "event.data.competitionId",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Competition Id",
      "i18key": "automation.event.field.event.data.competitionId.label"
    },
    "hint": {
      "default": "CompetitionAutomationData.competitionId",
      "i18key": "automation.event.field.event.data.competitionId.hint"
    },
    "sourceField": "competitionId"
  },
  {
    "path": "event.data.creatorId",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Creator Id",
      "i18key": "automation.event.field.event.data.creatorId.label"
    },
    "hint": {
      "default": "CompetitionAutomationData.creatorId",
      "i18key": "automation.event.field.event.data.creatorId.hint"
    },
    "sourceField": "creatorId"
  },
  {
    "path": "event.data.generation",
    "tsType": "number",
    "kind": "number",
    "optional": false,
    "label": {
      "default": "Generation",
      "i18key": "automation.event.field.event.data.generation.label"
    },
    "hint": {
      "default": "CompetitionAutomationData.generation",
      "i18key": "automation.event.field.event.data.generation.hint"
    },
    "sourceField": "generation"
  },
  {
    "path": "event.data.optionId",
    "tsType": "string | null",
    "kind": "string",
    "optional": true,
    "label": {
      "default": "Option Id",
      "i18key": "automation.event.field.event.data.optionId.label"
    },
    "hint": {
      "default": "CompetitionAutomationData.optionId",
      "i18key": "automation.event.field.event.data.optionId.hint"
    },
    "sourceField": "optionId"
  },
  {
    "path": "event.data.rankingId",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Ranking Id",
      "i18key": "automation.event.field.event.data.rankingId.label"
    },
    "hint": {
      "default": "CompetitionAutomationData.rankingId",
      "i18key": "automation.event.field.event.data.rankingId.hint"
    },
    "sourceField": "rankingId"
  },
  {
    "path": "event.data.roomId",
    "tsType": "string",
    "kind": "string",
    "optional": false,
    "label": {
      "default": "Room Id",
      "i18key": "automation.event.field.event.data.roomId.label"
    },
    "hint": {
      "default": "CompetitionAutomationData.roomId",
      "i18key": "automation.event.field.event.data.roomId.hint"
    },
    "sourceField": "roomId"
  },
  {
    "path": "event.data.selectionId",
    "tsType": "string | null",
    "kind": "string",
    "optional": true,
    "label": {
      "default": "Selection Id",
      "i18key": "automation.event.field.event.data.selectionId.label"
    },
    "hint": {
      "default": "CompetitionAutomationData.selectionId",
      "i18key": "automation.event.field.event.data.selectionId.hint"
    },
    "sourceField": "selectionId"
  },
  {
    "path": "event.data.selectionMode",
    "tsType": "\"highest_score\" | \"uniform_random\" | \"weighted_random\" | null",
    "kind": "string",
    "optional": true,
    "label": {
      "default": "Selection Mode",
      "i18key": "automation.event.field.event.data.selectionMode.label"
    },
    "hint": {
      "default": "CompetitionAutomationData.selectionMode",
      "i18key": "automation.event.field.event.data.selectionMode.hint"
    },
    "sourceField": "selectionMode"
  },
  {
    "path": "event.data.winnerId",
    "tsType": "string | null",
    "kind": "string",
    "optional": true,
    "label": {
      "default": "Winner Id",
      "i18key": "automation.event.field.event.data.winnerId.label"
    },
    "hint": {
      "default": "CompetitionAutomationData.winnerId",
      "i18key": "automation.event.field.event.data.winnerId.hint"
    },
    "sourceField": "winnerId"
  },
  {
    "path": "event.data.winnerScore",
    "tsType": "number | null",
    "kind": "number",
    "optional": true,
    "label": {
      "default": "Winner Score",
      "i18key": "automation.event.field.event.data.winnerScore.label"
    },
    "hint": {
      "default": "CompetitionAutomationData.winnerScore",
      "i18key": "automation.event.field.event.data.winnerScore.hint"
    },
    "sourceField": "winnerScore"
  }
] as const;

export const INTEL_FIELDS_CHAT = [
  {
    "path": "event.intel.comment.casefolded",
    "tsType": "string | null",
    "kind": "string",
    "optional": true,
    "label": {
      "default": "Casefolded",
      "i18key": "automation.event.field.event.intel.comment.casefolded.label"
    },
    "hint": {
      "default": "EventIntel.comment.casefolded",
      "i18key": "automation.event.field.event.intel.comment.casefolded.hint"
    }
  },
  {
    "path": "event.intel.comment.composition.allCaps",
    "tsType": "boolean | null",
    "kind": "boolean",
    "optional": true,
    "label": {
      "default": "All Caps",
      "i18key": "automation.event.field.event.intel.comment.composition.allCaps.label"
    },
    "hint": {
      "default": "EventIntel.comment.composition.allCaps",
      "i18key": "automation.event.field.event.intel.comment.composition.allCaps.hint"
    }
  },
  {
    "path": "event.intel.comment.composition.digits",
    "tsType": "number | null",
    "kind": "number",
    "optional": true,
    "label": {
      "default": "Digits",
      "i18key": "automation.event.field.event.intel.comment.composition.digits.label"
    },
    "hint": {
      "default": "EventIntel.comment.composition.digits",
      "i18key": "automation.event.field.event.intel.comment.composition.digits.hint"
    }
  },
  {
    "path": "event.intel.comment.composition.elongated",
    "tsType": "boolean | null",
    "kind": "boolean",
    "optional": true,
    "label": {
      "default": "Elongated",
      "i18key": "automation.event.field.event.intel.comment.composition.elongated.label"
    },
    "hint": {
      "default": "EventIntel.comment.composition.elongated",
      "i18key": "automation.event.field.event.intel.comment.composition.elongated.hint"
    }
  },
  {
    "path": "event.intel.comment.composition.emojiCount",
    "tsType": "number | null",
    "kind": "number",
    "optional": true,
    "label": {
      "default": "Emoji Count",
      "i18key": "automation.event.field.event.intel.comment.composition.emojiCount.label"
    },
    "hint": {
      "default": "EventIntel.comment.composition.emojiCount",
      "i18key": "automation.event.field.event.intel.comment.composition.emojiCount.hint"
    }
  },
  {
    "path": "event.intel.comment.composition.emojiOnly",
    "tsType": "boolean | null",
    "kind": "boolean",
    "optional": true,
    "label": {
      "default": "Emoji Only",
      "i18key": "automation.event.field.event.intel.comment.composition.emojiOnly.label"
    },
    "hint": {
      "default": "EventIntel.comment.composition.emojiOnly",
      "i18key": "automation.event.field.event.intel.comment.composition.emojiOnly.hint"
    }
  },
  {
    "path": "event.intel.comment.composition.emojiRatio",
    "tsType": "number | null",
    "kind": "number",
    "optional": true,
    "label": {
      "default": "Emoji Ratio",
      "i18key": "automation.event.field.event.intel.comment.composition.emojiRatio.label"
    },
    "hint": {
      "default": "EventIntel.comment.composition.emojiRatio",
      "i18key": "automation.event.field.event.intel.comment.composition.emojiRatio.hint"
    }
  },
  {
    "path": "event.intel.comment.composition.letters",
    "tsType": "number | null",
    "kind": "number",
    "optional": true,
    "label": {
      "default": "Letters",
      "i18key": "automation.event.field.event.intel.comment.composition.letters.label"
    },
    "hint": {
      "default": "EventIntel.comment.composition.letters",
      "i18key": "automation.event.field.event.intel.comment.composition.letters.hint"
    }
  },
  {
    "path": "event.intel.comment.composition.mentions",
    "tsType": "number | null",
    "kind": "number",
    "optional": true,
    "label": {
      "default": "Mentions",
      "i18key": "automation.event.field.event.intel.comment.composition.mentions.label"
    },
    "hint": {
      "default": "EventIntel.comment.composition.mentions",
      "i18key": "automation.event.field.event.intel.comment.composition.mentions.hint"
    }
  },
  {
    "path": "event.intel.comment.composition.repetitionScore",
    "tsType": "number | null",
    "kind": "number",
    "optional": true,
    "label": {
      "default": "Repetition Score",
      "i18key": "automation.event.field.event.intel.comment.composition.repetitionScore.label"
    },
    "hint": {
      "default": "EventIntel.comment.composition.repetitionScore",
      "i18key": "automation.event.field.event.intel.comment.composition.repetitionScore.hint"
    }
  },
  {
    "path": "event.intel.comment.composition.urls",
    "tsType": "number | null",
    "kind": "number",
    "optional": true,
    "label": {
      "default": "Urls",
      "i18key": "automation.event.field.event.intel.comment.composition.urls.label"
    },
    "hint": {
      "default": "EventIntel.comment.composition.urls",
      "i18key": "automation.event.field.event.intel.comment.composition.urls.hint"
    }
  },
  {
    "path": "event.intel.comment.language.candidates",
    "tsType": "JsonValue[] | null",
    "kind": "array",
    "optional": true,
    "label": {
      "default": "Candidates",
      "i18key": "automation.event.field.event.intel.comment.language.candidates.label"
    },
    "hint": {
      "default": "EventIntel.comment.language.candidates",
      "i18key": "automation.event.field.event.intel.comment.language.candidates.hint"
    }
  },
  {
    "path": "event.intel.comment.language.confidence",
    "tsType": "number",
    "kind": "number",
    "optional": true,
    "label": {
      "default": "Confidence",
      "i18key": "automation.event.field.event.intel.comment.language.confidence.label"
    },
    "hint": {
      "default": "EventIntel.comment.language.confidence",
      "i18key": "automation.event.field.event.intel.comment.language.confidence.hint"
    }
  },
  {
    "path": "event.intel.comment.language.top",
    "tsType": "string",
    "kind": "string",
    "optional": true,
    "label": {
      "default": "Top",
      "i18key": "automation.event.field.event.intel.comment.language.top.label"
    },
    "hint": {
      "default": "EventIntel.comment.language.top",
      "i18key": "automation.event.field.event.intel.comment.language.top.hint"
    }
  },
  {
    "path": "event.intel.comment.nfc",
    "tsType": "string | null",
    "kind": "string",
    "optional": true,
    "label": {
      "default": "Nfc",
      "i18key": "automation.event.field.event.intel.comment.nfc.label"
    },
    "hint": {
      "default": "EventIntel.comment.nfc",
      "i18key": "automation.event.field.event.intel.comment.nfc.hint"
    }
  },
  {
    "path": "event.intel.comment.nfkc",
    "tsType": "string | null",
    "kind": "string",
    "optional": true,
    "label": {
      "default": "Nfkc",
      "i18key": "automation.event.field.event.intel.comment.nfkc.label"
    },
    "hint": {
      "default": "EventIntel.comment.nfkc",
      "i18key": "automation.event.field.event.intel.comment.nfkc.hint"
    }
  },
  {
    "path": "event.intel.comment.normalized",
    "tsType": "string | null",
    "kind": "string",
    "optional": true,
    "label": {
      "default": "Normalized",
      "i18key": "automation.event.field.event.intel.comment.normalized.label"
    },
    "hint": {
      "default": "EventIntel.comment.normalized",
      "i18key": "automation.event.field.event.intel.comment.normalized.hint"
    }
  },
  {
    "path": "event.intel.comment.obfuscation.confusables",
    "tsType": "boolean | null",
    "kind": "boolean",
    "optional": true,
    "label": {
      "default": "Confusables",
      "i18key": "automation.event.field.event.intel.comment.obfuscation.confusables.label"
    },
    "hint": {
      "default": "EventIntel.comment.obfuscation.confusables",
      "i18key": "automation.event.field.event.intel.comment.obfuscation.confusables.hint"
    }
  },
  {
    "path": "event.intel.comment.obfuscation.detected",
    "tsType": "boolean | null",
    "kind": "boolean",
    "optional": true,
    "label": {
      "default": "Detected",
      "i18key": "automation.event.field.event.intel.comment.obfuscation.detected.label"
    },
    "hint": {
      "default": "EventIntel.comment.obfuscation.detected",
      "i18key": "automation.event.field.event.intel.comment.obfuscation.detected.hint"
    }
  },
  {
    "path": "event.intel.comment.obfuscation.flags",
    "tsType": "JsonValue[] | null",
    "kind": "array",
    "optional": true,
    "label": {
      "default": "Flags",
      "i18key": "automation.event.field.event.intel.comment.obfuscation.flags.label"
    },
    "hint": {
      "default": "EventIntel.comment.obfuscation.flags",
      "i18key": "automation.event.field.event.intel.comment.obfuscation.flags.hint"
    }
  },
  {
    "path": "event.intel.comment.obfuscation.leetspeak",
    "tsType": "boolean | null",
    "kind": "boolean",
    "optional": true,
    "label": {
      "default": "Leetspeak",
      "i18key": "automation.event.field.event.intel.comment.obfuscation.leetspeak.label"
    },
    "hint": {
      "default": "EventIntel.comment.obfuscation.leetspeak",
      "i18key": "automation.event.field.event.intel.comment.obfuscation.leetspeak.hint"
    }
  },
  {
    "path": "event.intel.comment.obfuscation.mixedScripts",
    "tsType": "boolean | null",
    "kind": "boolean",
    "optional": true,
    "label": {
      "default": "Mixed Scripts",
      "i18key": "automation.event.field.event.intel.comment.obfuscation.mixedScripts.label"
    },
    "hint": {
      "default": "EventIntel.comment.obfuscation.mixedScripts",
      "i18key": "automation.event.field.event.intel.comment.obfuscation.mixedScripts.hint"
    }
  },
  {
    "path": "event.intel.comment.obfuscation.punctuationFlood",
    "tsType": "boolean | null",
    "kind": "boolean",
    "optional": true,
    "label": {
      "default": "Punctuation Flood",
      "i18key": "automation.event.field.event.intel.comment.obfuscation.punctuationFlood.label"
    },
    "hint": {
      "default": "EventIntel.comment.obfuscation.punctuationFlood",
      "i18key": "automation.event.field.event.intel.comment.obfuscation.punctuationFlood.hint"
    }
  },
  {
    "path": "event.intel.comment.obfuscation.repetition",
    "tsType": "boolean | null",
    "kind": "boolean",
    "optional": true,
    "label": {
      "default": "Repetition",
      "i18key": "automation.event.field.event.intel.comment.obfuscation.repetition.label"
    },
    "hint": {
      "default": "EventIntel.comment.obfuscation.repetition",
      "i18key": "automation.event.field.event.intel.comment.obfuscation.repetition.hint"
    }
  },
  {
    "path": "event.intel.comment.obfuscation.score",
    "tsType": "number | null",
    "kind": "number",
    "optional": true,
    "label": {
      "default": "Score",
      "i18key": "automation.event.field.event.intel.comment.obfuscation.score.label"
    },
    "hint": {
      "default": "EventIntel.comment.obfuscation.score",
      "i18key": "automation.event.field.event.intel.comment.obfuscation.score.hint"
    }
  },
  {
    "path": "event.intel.comment.rebus.candidate",
    "tsType": "string | null",
    "kind": "string",
    "optional": true,
    "label": {
      "default": "Candidate",
      "i18key": "automation.event.field.event.intel.comment.rebus.candidate.label"
    },
    "hint": {
      "default": "EventIntel.comment.rebus.candidate",
      "i18key": "automation.event.field.event.intel.comment.rebus.candidate.hint"
    }
  },
  {
    "path": "event.intel.comment.rebus.confidence",
    "tsType": "number | null",
    "kind": "number",
    "optional": true,
    "label": {
      "default": "Confidence",
      "i18key": "automation.event.field.event.intel.comment.rebus.confidence.label"
    },
    "hint": {
      "default": "EventIntel.comment.rebus.confidence",
      "i18key": "automation.event.field.event.intel.comment.rebus.confidence.hint"
    }
  },
  {
    "path": "event.intel.comment.rebus.score",
    "tsType": "number | null",
    "kind": "number",
    "optional": true,
    "label": {
      "default": "Score",
      "i18key": "automation.event.field.event.intel.comment.rebus.score.label"
    },
    "hint": {
      "default": "EventIntel.comment.rebus.score",
      "i18key": "automation.event.field.event.intel.comment.rebus.score.hint"
    }
  },
  {
    "path": "event.intel.comment.rebus.strong",
    "tsType": "boolean | null",
    "kind": "boolean",
    "optional": true,
    "label": {
      "default": "Strong",
      "i18key": "automation.event.field.event.intel.comment.rebus.strong.label"
    },
    "hint": {
      "default": "EventIntel.comment.rebus.strong",
      "i18key": "automation.event.field.event.intel.comment.rebus.strong.hint"
    }
  },
  {
    "path": "event.intel.comment.spam.calibrated",
    "tsType": "boolean | null",
    "kind": "boolean",
    "optional": true,
    "label": {
      "default": "Calibrated",
      "i18key": "automation.event.field.event.intel.comment.spam.calibrated.label"
    },
    "hint": {
      "default": "EventIntel.comment.spam.calibrated",
      "i18key": "automation.event.field.event.intel.comment.spam.calibrated.hint"
    }
  },
  {
    "path": "event.intel.comment.spam.model",
    "tsType": "string | null",
    "kind": "string",
    "optional": true,
    "label": {
      "default": "Model",
      "i18key": "automation.event.field.event.intel.comment.spam.model.label"
    },
    "hint": {
      "default": "EventIntel.comment.spam.model",
      "i18key": "automation.event.field.event.intel.comment.spam.model.hint"
    }
  },
  {
    "path": "event.intel.comment.spam.reasons",
    "tsType": "JsonValue[] | null",
    "kind": "array",
    "optional": true,
    "label": {
      "default": "Reasons",
      "i18key": "automation.event.field.event.intel.comment.spam.reasons.label"
    },
    "hint": {
      "default": "EventIntel.comment.spam.reasons",
      "i18key": "automation.event.field.event.intel.comment.spam.reasons.hint"
    }
  },
  {
    "path": "event.intel.comment.spam.score",
    "tsType": "number | null",
    "kind": "number",
    "optional": true,
    "label": {
      "default": "Score",
      "i18key": "automation.event.field.event.intel.comment.spam.score.label"
    },
    "hint": {
      "default": "EventIntel.comment.spam.score",
      "i18key": "automation.event.field.event.intel.comment.spam.score.hint"
    }
  },
  {
    "path": "event.intel.comment.truncated",
    "tsType": "boolean",
    "kind": "boolean",
    "optional": true,
    "label": {
      "default": "Truncated",
      "i18key": "automation.event.field.event.intel.comment.truncated.label"
    },
    "hint": {
      "default": "EventIntel.comment.truncated",
      "i18key": "automation.event.field.event.intel.comment.truncated.hint"
    }
  },
  {
    "path": "event.intel.comment.tts.confidence",
    "tsType": "number | null",
    "kind": "number",
    "optional": true,
    "label": {
      "default": "Confidence",
      "i18key": "automation.event.field.event.intel.comment.tts.confidence.label"
    },
    "hint": {
      "default": "EventIntel.comment.tts.confidence",
      "i18key": "automation.event.field.event.intel.comment.tts.confidence.hint"
    }
  },
  {
    "path": "event.intel.comment.tts.language",
    "tsType": "string | null",
    "kind": "string",
    "optional": true,
    "label": {
      "default": "Language",
      "i18key": "automation.event.field.event.intel.comment.tts.language.label"
    },
    "hint": {
      "default": "EventIntel.comment.tts.language",
      "i18key": "automation.event.field.event.intel.comment.tts.language.hint"
    }
  },
  {
    "path": "event.intel.comment.tts.pronunciation.confidence",
    "tsType": "number | null",
    "kind": "number",
    "optional": true,
    "label": {
      "default": "Confidence",
      "i18key": "automation.event.field.event.intel.comment.tts.pronunciation.confidence.label"
    },
    "hint": {
      "default": "EventIntel.comment.tts.pronunciation.confidence",
      "i18key": "automation.event.field.event.intel.comment.tts.pronunciation.confidence.hint"
    }
  },
  {
    "path": "event.intel.comment.tts.pronunciation.dialect",
    "tsType": "string | null",
    "kind": "string",
    "optional": true,
    "label": {
      "default": "Dialect",
      "i18key": "automation.event.field.event.intel.comment.tts.pronunciation.dialect.label"
    },
    "hint": {
      "default": "EventIntel.comment.tts.pronunciation.dialect",
      "i18key": "automation.event.field.event.intel.comment.tts.pronunciation.dialect.hint"
    }
  },
  {
    "path": "event.intel.comment.tts.pronunciation.ipa",
    "tsType": "string | null",
    "kind": "string",
    "optional": true,
    "label": {
      "default": "Ipa",
      "i18key": "automation.event.field.event.intel.comment.tts.pronunciation.ipa.label"
    },
    "hint": {
      "default": "EventIntel.comment.tts.pronunciation.ipa",
      "i18key": "automation.event.field.event.intel.comment.tts.pronunciation.ipa.hint"
    }
  },
  {
    "path": "event.intel.comment.tts.pronunciation.language",
    "tsType": "string | null",
    "kind": "string",
    "optional": true,
    "label": {
      "default": "Language",
      "i18key": "automation.event.field.event.intel.comment.tts.pronunciation.language.label"
    },
    "hint": {
      "default": "EventIntel.comment.tts.pronunciation.language",
      "i18key": "automation.event.field.event.intel.comment.tts.pronunciation.language.hint"
    }
  },
  {
    "path": "event.intel.comment.tts.reason",
    "tsType": "string | null",
    "kind": "string",
    "optional": true,
    "label": {
      "default": "Reason",
      "i18key": "automation.event.field.event.intel.comment.tts.reason.label"
    },
    "hint": {
      "default": "EventIntel.comment.tts.reason",
      "i18key": "automation.event.field.event.intel.comment.tts.reason.hint"
    }
  },
  {
    "path": "event.intel.comment.tts.source",
    "tsType": "string | null",
    "kind": "string",
    "optional": true,
    "label": {
      "default": "Source",
      "i18key": "automation.event.field.event.intel.comment.tts.source.label"
    },
    "hint": {
      "default": "EventIntel.comment.tts.source",
      "i18key": "automation.event.field.event.intel.comment.tts.source.hint"
    }
  },
  {
    "path": "event.intel.comment.tts.speak",
    "tsType": "boolean",
    "kind": "boolean",
    "optional": true,
    "label": {
      "default": "Speak",
      "i18key": "automation.event.field.event.intel.comment.tts.speak.label"
    },
    "hint": {
      "default": "EventIntel.comment.tts.speak",
      "i18key": "automation.event.field.event.intel.comment.tts.speak.hint"
    }
  },
  {
    "path": "event.intel.comment.tts.text",
    "tsType": "string",
    "kind": "string",
    "optional": true,
    "label": {
      "default": "Text",
      "i18key": "automation.event.field.event.intel.comment.tts.text.label"
    },
    "hint": {
      "default": "EventIntel.comment.tts.text",
      "i18key": "automation.event.field.event.intel.comment.tts.text.hint"
    }
  },
  {
    "path": "event.intel.comment.unicode.bidirectional",
    "tsType": "number | null",
    "kind": "number",
    "optional": true,
    "label": {
      "default": "Bidirectional",
      "i18key": "automation.event.field.event.intel.comment.unicode.bidirectional.label"
    },
    "hint": {
      "default": "EventIntel.comment.unicode.bidirectional",
      "i18key": "automation.event.field.event.intel.comment.unicode.bidirectional.hint"
    }
  },
  {
    "path": "event.intel.comment.unicode.confusables",
    "tsType": "number | null",
    "kind": "number",
    "optional": true,
    "label": {
      "default": "Confusables",
      "i18key": "automation.event.field.event.intel.comment.unicode.confusables.label"
    },
    "hint": {
      "default": "EventIntel.comment.unicode.confusables",
      "i18key": "automation.event.field.event.intel.comment.unicode.confusables.hint"
    }
  },
  {
    "path": "event.intel.comment.unicode.invisible",
    "tsType": "number | null",
    "kind": "number",
    "optional": true,
    "label": {
      "default": "Invisible",
      "i18key": "automation.event.field.event.intel.comment.unicode.invisible.label"
    },
    "hint": {
      "default": "EventIntel.comment.unicode.invisible",
      "i18key": "automation.event.field.event.intel.comment.unicode.invisible.hint"
    }
  },
  {
    "path": "event.intel.comment.unicode.mixedScripts",
    "tsType": "boolean | null",
    "kind": "boolean",
    "optional": true,
    "label": {
      "default": "Mixed Scripts",
      "i18key": "automation.event.field.event.intel.comment.unicode.mixedScripts.label"
    },
    "hint": {
      "default": "EventIntel.comment.unicode.mixedScripts",
      "i18key": "automation.event.field.event.intel.comment.unicode.mixedScripts.hint"
    }
  },
  {
    "path": "event.intel.comment.unicode.score",
    "tsType": "number | null",
    "kind": "number",
    "optional": true,
    "label": {
      "default": "Score",
      "i18key": "automation.event.field.event.intel.comment.unicode.score.label"
    },
    "hint": {
      "default": "EventIntel.comment.unicode.score",
      "i18key": "automation.event.field.event.intel.comment.unicode.score.hint"
    }
  },
  {
    "path": "event.intel.comment.unicode.suspicious",
    "tsType": "boolean | null",
    "kind": "boolean",
    "optional": true,
    "label": {
      "default": "Suspicious",
      "i18key": "automation.event.field.event.intel.comment.unicode.suspicious.label"
    },
    "hint": {
      "default": "EventIntel.comment.unicode.suspicious",
      "i18key": "automation.event.field.event.intel.comment.unicode.suspicious.hint"
    }
  },
  {
    "path": "event.intel.decisions",
    "tsType": "{ \"action\": string | string | string | string | string; \"confidence\": number | null; \"decider\": { \"id\": string; \"kind\": string }; \"evidenceRefs\": string[]; \"policy\": { \"id\": string; \"revision\": number | null } | null; \"reasons\": string[]; \"schemaVersion\": number; \"status\": string | string | string | string | string; \"targets\": string | string | string | string[] }[]",
    "kind": "array",
    "optional": true,
    "label": {
      "default": "Decisions",
      "i18key": "automation.event.field.event.intel.decisions.label"
    },
    "hint": {
      "default": "EventIntel.decisions",
      "i18key": "automation.event.field.event.intel.decisions.hint"
    }
  },
  {
    "path": "event.intel.processing.status",
    "tsType": "string",
    "kind": "string",
    "optional": true,
    "label": {
      "default": "Status",
      "i18key": "automation.event.field.event.intel.processing.status.label"
    },
    "hint": {
      "default": "EventIntel.processing.status",
      "i18key": "automation.event.field.event.intel.processing.status.hint"
    }
  },
  {
    "path": "event.intel.user.nickname.language.candidates",
    "tsType": "JsonValue[] | null",
    "kind": "array",
    "optional": true,
    "label": {
      "default": "Candidates",
      "i18key": "automation.event.field.event.intel.user.nickname.language.candidates.label"
    },
    "hint": {
      "default": "EventIntel.user.nickname.language.candidates",
      "i18key": "automation.event.field.event.intel.user.nickname.language.candidates.hint"
    }
  },
  {
    "path": "event.intel.user.nickname.language.confidence",
    "tsType": "number",
    "kind": "number",
    "optional": true,
    "label": {
      "default": "Confidence",
      "i18key": "automation.event.field.event.intel.user.nickname.language.confidence.label"
    },
    "hint": {
      "default": "EventIntel.user.nickname.language.confidence",
      "i18key": "automation.event.field.event.intel.user.nickname.language.confidence.hint"
    }
  },
  {
    "path": "event.intel.user.nickname.language.top",
    "tsType": "string",
    "kind": "string",
    "optional": true,
    "label": {
      "default": "Top",
      "i18key": "automation.event.field.event.intel.user.nickname.language.top.label"
    },
    "hint": {
      "default": "EventIntel.user.nickname.language.top",
      "i18key": "automation.event.field.event.intel.user.nickname.language.top.hint"
    }
  },
  {
    "path": "event.intel.user.nickname.normalized",
    "tsType": "string | null",
    "kind": "string",
    "optional": true,
    "label": {
      "default": "Normalized",
      "i18key": "automation.event.field.event.intel.user.nickname.normalized.label"
    },
    "hint": {
      "default": "EventIntel.user.nickname.normalized",
      "i18key": "automation.event.field.event.intel.user.nickname.normalized.hint"
    }
  },
  {
    "path": "event.intel.user.nickname.tts.confidence",
    "tsType": "number | null",
    "kind": "number",
    "optional": true,
    "label": {
      "default": "Confidence",
      "i18key": "automation.event.field.event.intel.user.nickname.tts.confidence.label"
    },
    "hint": {
      "default": "EventIntel.user.nickname.tts.confidence",
      "i18key": "automation.event.field.event.intel.user.nickname.tts.confidence.hint"
    }
  },
  {
    "path": "event.intel.user.nickname.tts.language",
    "tsType": "string | null",
    "kind": "string",
    "optional": true,
    "label": {
      "default": "Language",
      "i18key": "automation.event.field.event.intel.user.nickname.tts.language.label"
    },
    "hint": {
      "default": "EventIntel.user.nickname.tts.language",
      "i18key": "automation.event.field.event.intel.user.nickname.tts.language.hint"
    }
  },
  {
    "path": "event.intel.user.nickname.tts.pronunciation.confidence",
    "tsType": "number | null",
    "kind": "number",
    "optional": true,
    "label": {
      "default": "Confidence",
      "i18key": "automation.event.field.event.intel.user.nickname.tts.pronunciation.confidence.label"
    },
    "hint": {
      "default": "EventIntel.user.nickname.tts.pronunciation.confidence",
      "i18key": "automation.event.field.event.intel.user.nickname.tts.pronunciation.confidence.hint"
    }
  },
  {
    "path": "event.intel.user.nickname.tts.pronunciation.dialect",
    "tsType": "string | null",
    "kind": "string",
    "optional": true,
    "label": {
      "default": "Dialect",
      "i18key": "automation.event.field.event.intel.user.nickname.tts.pronunciation.dialect.label"
    },
    "hint": {
      "default": "EventIntel.user.nickname.tts.pronunciation.dialect",
      "i18key": "automation.event.field.event.intel.user.nickname.tts.pronunciation.dialect.hint"
    }
  },
  {
    "path": "event.intel.user.nickname.tts.pronunciation.ipa",
    "tsType": "string | null",
    "kind": "string",
    "optional": true,
    "label": {
      "default": "Ipa",
      "i18key": "automation.event.field.event.intel.user.nickname.tts.pronunciation.ipa.label"
    },
    "hint": {
      "default": "EventIntel.user.nickname.tts.pronunciation.ipa",
      "i18key": "automation.event.field.event.intel.user.nickname.tts.pronunciation.ipa.hint"
    }
  },
  {
    "path": "event.intel.user.nickname.tts.pronunciation.language",
    "tsType": "string | null",
    "kind": "string",
    "optional": true,
    "label": {
      "default": "Language",
      "i18key": "automation.event.field.event.intel.user.nickname.tts.pronunciation.language.label"
    },
    "hint": {
      "default": "EventIntel.user.nickname.tts.pronunciation.language",
      "i18key": "automation.event.field.event.intel.user.nickname.tts.pronunciation.language.hint"
    }
  },
  {
    "path": "event.intel.user.nickname.tts.reason",
    "tsType": "string | null",
    "kind": "string",
    "optional": true,
    "label": {
      "default": "Reason",
      "i18key": "automation.event.field.event.intel.user.nickname.tts.reason.label"
    },
    "hint": {
      "default": "EventIntel.user.nickname.tts.reason",
      "i18key": "automation.event.field.event.intel.user.nickname.tts.reason.hint"
    }
  },
  {
    "path": "event.intel.user.nickname.tts.source",
    "tsType": "string | null",
    "kind": "string",
    "optional": true,
    "label": {
      "default": "Source",
      "i18key": "automation.event.field.event.intel.user.nickname.tts.source.label"
    },
    "hint": {
      "default": "EventIntel.user.nickname.tts.source",
      "i18key": "automation.event.field.event.intel.user.nickname.tts.source.hint"
    }
  },
  {
    "path": "event.intel.user.nickname.tts.speak",
    "tsType": "boolean",
    "kind": "boolean",
    "optional": true,
    "label": {
      "default": "Speak",
      "i18key": "automation.event.field.event.intel.user.nickname.tts.speak.label"
    },
    "hint": {
      "default": "EventIntel.user.nickname.tts.speak",
      "i18key": "automation.event.field.event.intel.user.nickname.tts.speak.hint"
    }
  },
  {
    "path": "event.intel.user.nickname.tts.text",
    "tsType": "string",
    "kind": "string",
    "optional": true,
    "label": {
      "default": "Text",
      "i18key": "automation.event.field.event.intel.user.nickname.tts.text.label"
    },
    "hint": {
      "default": "EventIntel.user.nickname.tts.text",
      "i18key": "automation.event.field.event.intel.user.nickname.tts.text.hint"
    }
  },
  {
    "path": "event.intel.user.uniqueId.composition.allCaps",
    "tsType": "boolean | null",
    "kind": "boolean",
    "optional": true,
    "label": {
      "default": "All Caps",
      "i18key": "automation.event.field.event.intel.user.uniqueId.composition.allCaps.label"
    },
    "hint": {
      "default": "EventIntel.user.uniqueId.composition.allCaps",
      "i18key": "automation.event.field.event.intel.user.uniqueId.composition.allCaps.hint"
    }
  },
  {
    "path": "event.intel.user.uniqueId.composition.digits",
    "tsType": "number | null",
    "kind": "number",
    "optional": true,
    "label": {
      "default": "Digits",
      "i18key": "automation.event.field.event.intel.user.uniqueId.composition.digits.label"
    },
    "hint": {
      "default": "EventIntel.user.uniqueId.composition.digits",
      "i18key": "automation.event.field.event.intel.user.uniqueId.composition.digits.hint"
    }
  },
  {
    "path": "event.intel.user.uniqueId.composition.elongated",
    "tsType": "boolean | null",
    "kind": "boolean",
    "optional": true,
    "label": {
      "default": "Elongated",
      "i18key": "automation.event.field.event.intel.user.uniqueId.composition.elongated.label"
    },
    "hint": {
      "default": "EventIntel.user.uniqueId.composition.elongated",
      "i18key": "automation.event.field.event.intel.user.uniqueId.composition.elongated.hint"
    }
  },
  {
    "path": "event.intel.user.uniqueId.composition.emojiCount",
    "tsType": "number | null",
    "kind": "number",
    "optional": true,
    "label": {
      "default": "Emoji Count",
      "i18key": "automation.event.field.event.intel.user.uniqueId.composition.emojiCount.label"
    },
    "hint": {
      "default": "EventIntel.user.uniqueId.composition.emojiCount",
      "i18key": "automation.event.field.event.intel.user.uniqueId.composition.emojiCount.hint"
    }
  },
  {
    "path": "event.intel.user.uniqueId.composition.emojiOnly",
    "tsType": "boolean | null",
    "kind": "boolean",
    "optional": true,
    "label": {
      "default": "Emoji Only",
      "i18key": "automation.event.field.event.intel.user.uniqueId.composition.emojiOnly.label"
    },
    "hint": {
      "default": "EventIntel.user.uniqueId.composition.emojiOnly",
      "i18key": "automation.event.field.event.intel.user.uniqueId.composition.emojiOnly.hint"
    }
  },
  {
    "path": "event.intel.user.uniqueId.composition.emojiRatio",
    "tsType": "number | null",
    "kind": "number",
    "optional": true,
    "label": {
      "default": "Emoji Ratio",
      "i18key": "automation.event.field.event.intel.user.uniqueId.composition.emojiRatio.label"
    },
    "hint": {
      "default": "EventIntel.user.uniqueId.composition.emojiRatio",
      "i18key": "automation.event.field.event.intel.user.uniqueId.composition.emojiRatio.hint"
    }
  },
  {
    "path": "event.intel.user.uniqueId.composition.letters",
    "tsType": "number | null",
    "kind": "number",
    "optional": true,
    "label": {
      "default": "Letters",
      "i18key": "automation.event.field.event.intel.user.uniqueId.composition.letters.label"
    },
    "hint": {
      "default": "EventIntel.user.uniqueId.composition.letters",
      "i18key": "automation.event.field.event.intel.user.uniqueId.composition.letters.hint"
    }
  },
  {
    "path": "event.intel.user.uniqueId.composition.mentions",
    "tsType": "number | null",
    "kind": "number",
    "optional": true,
    "label": {
      "default": "Mentions",
      "i18key": "automation.event.field.event.intel.user.uniqueId.composition.mentions.label"
    },
    "hint": {
      "default": "EventIntel.user.uniqueId.composition.mentions",
      "i18key": "automation.event.field.event.intel.user.uniqueId.composition.mentions.hint"
    }
  },
  {
    "path": "event.intel.user.uniqueId.composition.repetitionScore",
    "tsType": "number | null",
    "kind": "number",
    "optional": true,
    "label": {
      "default": "Repetition Score",
      "i18key": "automation.event.field.event.intel.user.uniqueId.composition.repetitionScore.label"
    },
    "hint": {
      "default": "EventIntel.user.uniqueId.composition.repetitionScore",
      "i18key": "automation.event.field.event.intel.user.uniqueId.composition.repetitionScore.hint"
    }
  },
  {
    "path": "event.intel.user.uniqueId.composition.urls",
    "tsType": "number | null",
    "kind": "number",
    "optional": true,
    "label": {
      "default": "Urls",
      "i18key": "automation.event.field.event.intel.user.uniqueId.composition.urls.label"
    },
    "hint": {
      "default": "EventIntel.user.uniqueId.composition.urls",
      "i18key": "automation.event.field.event.intel.user.uniqueId.composition.urls.hint"
    }
  },
  {
    "path": "event.intel.user.uniqueId.language.candidates",
    "tsType": "JsonValue[] | null",
    "kind": "array",
    "optional": true,
    "label": {
      "default": "Candidates",
      "i18key": "automation.event.field.event.intel.user.uniqueId.language.candidates.label"
    },
    "hint": {
      "default": "EventIntel.user.uniqueId.language.candidates",
      "i18key": "automation.event.field.event.intel.user.uniqueId.language.candidates.hint"
    }
  },
  {
    "path": "event.intel.user.uniqueId.language.confidence",
    "tsType": "number",
    "kind": "number",
    "optional": true,
    "label": {
      "default": "Confidence",
      "i18key": "automation.event.field.event.intel.user.uniqueId.language.confidence.label"
    },
    "hint": {
      "default": "EventIntel.user.uniqueId.language.confidence",
      "i18key": "automation.event.field.event.intel.user.uniqueId.language.confidence.hint"
    }
  },
  {
    "path": "event.intel.user.uniqueId.language.top",
    "tsType": "string",
    "kind": "string",
    "optional": true,
    "label": {
      "default": "Top",
      "i18key": "automation.event.field.event.intel.user.uniqueId.language.top.label"
    },
    "hint": {
      "default": "EventIntel.user.uniqueId.language.top",
      "i18key": "automation.event.field.event.intel.user.uniqueId.language.top.hint"
    }
  }
] as const;

export const INTEL_FIELDS_USER = [
  {
    "path": "event.intel.user.nickname.language.candidates",
    "tsType": "JsonValue[] | null",
    "kind": "array",
    "optional": true,
    "label": {
      "default": "Candidates",
      "i18key": "automation.event.field.event.intel.user.nickname.language.candidates.label"
    },
    "hint": {
      "default": "EventIntel.user.nickname.language.candidates",
      "i18key": "automation.event.field.event.intel.user.nickname.language.candidates.hint"
    }
  },
  {
    "path": "event.intel.user.nickname.language.confidence",
    "tsType": "number",
    "kind": "number",
    "optional": true,
    "label": {
      "default": "Confidence",
      "i18key": "automation.event.field.event.intel.user.nickname.language.confidence.label"
    },
    "hint": {
      "default": "EventIntel.user.nickname.language.confidence",
      "i18key": "automation.event.field.event.intel.user.nickname.language.confidence.hint"
    }
  },
  {
    "path": "event.intel.user.nickname.language.top",
    "tsType": "string",
    "kind": "string",
    "optional": true,
    "label": {
      "default": "Top",
      "i18key": "automation.event.field.event.intel.user.nickname.language.top.label"
    },
    "hint": {
      "default": "EventIntel.user.nickname.language.top",
      "i18key": "automation.event.field.event.intel.user.nickname.language.top.hint"
    }
  },
  {
    "path": "event.intel.user.nickname.normalized",
    "tsType": "string | null",
    "kind": "string",
    "optional": true,
    "label": {
      "default": "Normalized",
      "i18key": "automation.event.field.event.intel.user.nickname.normalized.label"
    },
    "hint": {
      "default": "EventIntel.user.nickname.normalized",
      "i18key": "automation.event.field.event.intel.user.nickname.normalized.hint"
    }
  },
  {
    "path": "event.intel.user.nickname.tts.confidence",
    "tsType": "number | null",
    "kind": "number",
    "optional": true,
    "label": {
      "default": "Confidence",
      "i18key": "automation.event.field.event.intel.user.nickname.tts.confidence.label"
    },
    "hint": {
      "default": "EventIntel.user.nickname.tts.confidence",
      "i18key": "automation.event.field.event.intel.user.nickname.tts.confidence.hint"
    }
  },
  {
    "path": "event.intel.user.nickname.tts.language",
    "tsType": "string | null",
    "kind": "string",
    "optional": true,
    "label": {
      "default": "Language",
      "i18key": "automation.event.field.event.intel.user.nickname.tts.language.label"
    },
    "hint": {
      "default": "EventIntel.user.nickname.tts.language",
      "i18key": "automation.event.field.event.intel.user.nickname.tts.language.hint"
    }
  },
  {
    "path": "event.intel.user.nickname.tts.pronunciation.confidence",
    "tsType": "number | null",
    "kind": "number",
    "optional": true,
    "label": {
      "default": "Confidence",
      "i18key": "automation.event.field.event.intel.user.nickname.tts.pronunciation.confidence.label"
    },
    "hint": {
      "default": "EventIntel.user.nickname.tts.pronunciation.confidence",
      "i18key": "automation.event.field.event.intel.user.nickname.tts.pronunciation.confidence.hint"
    }
  },
  {
    "path": "event.intel.user.nickname.tts.pronunciation.dialect",
    "tsType": "string | null",
    "kind": "string",
    "optional": true,
    "label": {
      "default": "Dialect",
      "i18key": "automation.event.field.event.intel.user.nickname.tts.pronunciation.dialect.label"
    },
    "hint": {
      "default": "EventIntel.user.nickname.tts.pronunciation.dialect",
      "i18key": "automation.event.field.event.intel.user.nickname.tts.pronunciation.dialect.hint"
    }
  },
  {
    "path": "event.intel.user.nickname.tts.pronunciation.ipa",
    "tsType": "string | null",
    "kind": "string",
    "optional": true,
    "label": {
      "default": "Ipa",
      "i18key": "automation.event.field.event.intel.user.nickname.tts.pronunciation.ipa.label"
    },
    "hint": {
      "default": "EventIntel.user.nickname.tts.pronunciation.ipa",
      "i18key": "automation.event.field.event.intel.user.nickname.tts.pronunciation.ipa.hint"
    }
  },
  {
    "path": "event.intel.user.nickname.tts.pronunciation.language",
    "tsType": "string | null",
    "kind": "string",
    "optional": true,
    "label": {
      "default": "Language",
      "i18key": "automation.event.field.event.intel.user.nickname.tts.pronunciation.language.label"
    },
    "hint": {
      "default": "EventIntel.user.nickname.tts.pronunciation.language",
      "i18key": "automation.event.field.event.intel.user.nickname.tts.pronunciation.language.hint"
    }
  },
  {
    "path": "event.intel.user.nickname.tts.reason",
    "tsType": "string | null",
    "kind": "string",
    "optional": true,
    "label": {
      "default": "Reason",
      "i18key": "automation.event.field.event.intel.user.nickname.tts.reason.label"
    },
    "hint": {
      "default": "EventIntel.user.nickname.tts.reason",
      "i18key": "automation.event.field.event.intel.user.nickname.tts.reason.hint"
    }
  },
  {
    "path": "event.intel.user.nickname.tts.source",
    "tsType": "string | null",
    "kind": "string",
    "optional": true,
    "label": {
      "default": "Source",
      "i18key": "automation.event.field.event.intel.user.nickname.tts.source.label"
    },
    "hint": {
      "default": "EventIntel.user.nickname.tts.source",
      "i18key": "automation.event.field.event.intel.user.nickname.tts.source.hint"
    }
  },
  {
    "path": "event.intel.user.nickname.tts.speak",
    "tsType": "boolean",
    "kind": "boolean",
    "optional": true,
    "label": {
      "default": "Speak",
      "i18key": "automation.event.field.event.intel.user.nickname.tts.speak.label"
    },
    "hint": {
      "default": "EventIntel.user.nickname.tts.speak",
      "i18key": "automation.event.field.event.intel.user.nickname.tts.speak.hint"
    }
  },
  {
    "path": "event.intel.user.nickname.tts.text",
    "tsType": "string",
    "kind": "string",
    "optional": true,
    "label": {
      "default": "Text",
      "i18key": "automation.event.field.event.intel.user.nickname.tts.text.label"
    },
    "hint": {
      "default": "EventIntel.user.nickname.tts.text",
      "i18key": "automation.event.field.event.intel.user.nickname.tts.text.hint"
    }
  },
  {
    "path": "event.intel.processing.status",
    "tsType": "string",
    "kind": "string",
    "optional": true,
    "label": {
      "default": "Status",
      "i18key": "automation.event.field.event.intel.processing.status.label"
    },
    "hint": {
      "default": "EventIntel.processing.status",
      "i18key": "automation.event.field.event.intel.processing.status.hint"
    }
  }
] as const;

export const INTEL_FIELDS_PROCESSING = [
  {
    "path": "event.intel.processing.status",
    "tsType": "string",
    "kind": "string",
    "optional": true,
    "label": {
      "default": "Status",
      "i18key": "automation.event.field.event.intel.processing.status.label"
    },
    "hint": {
      "default": "EventIntel.processing.status",
      "i18key": "automation.event.field.event.intel.processing.status.hint"
    }
  }
] as const;

export const INTEL_SAMPLE_CHAT = {
  "comment": {
    "casefolded": "sample",
    "composition": {
      "allCaps": false,
      "digits": 1,
      "elongated": false,
      "emojiCount": 1,
      "emojiOnly": false,
      "emojiRatio": 1,
      "letters": 1,
      "mentions": 1,
      "repetitionScore": 1,
      "urls": 1
    },
    "language": {
      "candidates": [],
      "confidence": 0.9,
      "top": "en"
    },
    "nfc": "sample",
    "nfkc": "sample",
    "normalized": "hello there",
    "obfuscation": {
      "confusables": false,
      "detected": false,
      "flags": [],
      "leetspeak": false,
      "mixedScripts": false,
      "punctuationFlood": false,
      "repetition": false,
      "score": 1
    },
    "rebus": {
      "candidate": "sample",
      "confidence": 1,
      "score": 1,
      "strong": false
    },
    "spam": {
      "calibrated": false,
      "model": "sample",
      "reasons": [],
      "score": 0.04,
      "detected": false
    },
    "truncated": false,
    "tts": {
      "confidence": 0.9,
      "language": "en",
      "pronunciation": {
        "confidence": 1,
        "dialect": "sample",
        "ipa": "sample",
        "language": "sample"
      },
      "reason": "sample",
      "source": "sample",
      "speak": false,
      "text": "hello there"
    },
    "unicode": {
      "bidirectional": 1,
      "confusables": 1,
      "invisible": 1,
      "mixedScripts": false,
      "score": 1,
      "suspicious": false
    }
  },
  "decisions": [],
  "processing": {
    "status": "sample"
  },
  "providers": {},
  "user": {
    "nickname": {
      "language": {
        "candidates": [],
        "confidence": 1,
        "top": "sample"
      },
      "normalized": "Viewer Demo",
      "tts": {
        "confidence": 1,
        "language": "sample",
        "pronunciation": {
          "confidence": 1,
          "dialect": "sample",
          "ipa": "sample",
          "language": "sample"
        },
        "reason": "sample",
        "source": "sample",
        "speak": false,
        "text": "Viewer Demo"
      }
    },
    "uniqueId": {
      "composition": {
        "allCaps": false,
        "digits": 1,
        "elongated": false,
        "emojiCount": 1,
        "emojiOnly": false,
        "emojiRatio": 1,
        "letters": 1,
        "mentions": 1,
        "repetitionScore": 1,
        "urls": 1
      },
      "language": {
        "candidates": [],
        "confidence": 1,
        "top": "sample"
      }
    }
  }
} as const;

export const INTEL_SAMPLE_DEFAULT = {
  "comment": {
    "casefolded": "sample",
    "composition": {
      "allCaps": false,
      "digits": 1,
      "elongated": false,
      "emojiCount": 1,
      "emojiOnly": false,
      "emojiRatio": 1,
      "letters": 1,
      "mentions": 1,
      "repetitionScore": 1,
      "urls": 1
    },
    "language": {
      "candidates": [],
      "confidence": 1,
      "top": "sample"
    },
    "nfc": "sample",
    "nfkc": "sample",
    "normalized": "sample",
    "obfuscation": {
      "confusables": false,
      "detected": false,
      "flags": [],
      "leetspeak": false,
      "mixedScripts": false,
      "punctuationFlood": false,
      "repetition": false,
      "score": 1
    },
    "rebus": {
      "candidate": "sample",
      "confidence": 1,
      "score": 1,
      "strong": false
    },
    "spam": {
      "calibrated": false,
      "model": "sample",
      "reasons": [],
      "score": 1
    },
    "truncated": false,
    "tts": {
      "confidence": 1,
      "language": "sample",
      "pronunciation": {
        "confidence": 1,
        "dialect": "sample",
        "ipa": "sample",
        "language": "sample"
      },
      "reason": "sample",
      "source": "sample",
      "speak": false,
      "text": "sample"
    },
    "unicode": {
      "bidirectional": 1,
      "confusables": 1,
      "invisible": 1,
      "mixedScripts": false,
      "score": 1,
      "suspicious": false
    }
  },
  "decisions": [],
  "processing": {
    "status": "sample"
  },
  "providers": {},
  "user": {
    "nickname": {
      "language": {
        "candidates": [],
        "confidence": 1,
        "top": "sample"
      },
      "normalized": "sample",
      "tts": {
        "confidence": 1,
        "language": "sample",
        "pronunciation": {
          "confidence": 1,
          "dialect": "sample",
          "ipa": "sample",
          "language": "sample"
        },
        "reason": "sample",
        "source": "sample",
        "speak": false,
        "text": "sample"
      }
    },
    "uniqueId": {
      "composition": {
        "allCaps": false,
        "digits": 1,
        "elongated": false,
        "emojiCount": 1,
        "emojiOnly": false,
        "emojiRatio": 1,
        "letters": 1,
        "mentions": 1,
        "repetitionScore": 1,
        "urls": 1
      },
      "language": {
        "candidates": [],
        "confidence": 1,
        "top": "sample"
      }
    }
  }
} as const;
