// THIS FILE IS GENERATED. Run bun scripts/task.ts contracts.

import {
  ENVELOPE_FIELDS,
  DATA_FIELDS_CHAT_AUTOMATION_DATA,
  INTEL_FIELDS_CHAT,
  USER_SAMPLE,
  INTEL_SAMPLE_CHAT,
  DATA_FIELDS_EMOTE_CHAT_AUTOMATION_DATA,
  INTEL_FIELDS_USER,
  INTEL_SAMPLE_DEFAULT,
  DATA_FIELDS_GIFT_AUTOMATION_DATA,
  DATA_FIELDS_LIKE_AUTOMATION_DATA,
  DATA_FIELDS_SOCIAL_AUTOMATION_DATA,
  DATA_FIELDS_MEMBER_AUTOMATION_DATA,
  DATA_FIELDS_ROOM_STATS_AUTOMATION_DATA,
  INTEL_FIELDS_PROCESSING,
  DATA_FIELDS_CONNECTION_AUTOMATION_DATA,
  DATA_FIELDS_SUBSCRIBE_AUTOMATION_DATA,
  DATA_FIELDS_ENVELOPE_AUTOMATION_DATA,
  DATA_FIELDS_CONTROL_AUTOMATION_DATA,
  DATA_FIELDS_QUESTION_AUTOMATION_DATA,
  DATA_FIELDS_ROOM_PIN_AUTOMATION_DATA,
  DATA_FIELDS_ROOM_AUTOMATION_DATA,
  DATA_FIELDS_BANNER_AUTOMATION_DATA,
  DATA_FIELDS_GOAL_UPDATE_AUTOMATION_DATA,
  DATA_FIELDS_LINK_MIC_AUTOMATION_DATA,
} from '../../generated/event-fields.generated.ts';

export const V1_INPUT_REGISTRY = {
  "tiktok.chat": {
    "dataInterface": "ChatAutomationData",
    "sourceInterface": "WebcastChatMessage",
    "sampleEvent": {
      "id": "sample-event",
      "type": "tiktok.chat",
      "timestamp": 0,
      "user": USER_SAMPLE,
      "data": {
        "args": "sample",
        "command": "sample",
        "comment": "Hello there",
        "emotes": [],
        "isHistory": false,
        "method": "WebcastSampleMessage",
        "msgId": "1",
        "prefix": "sample"
      },
      "intel": INTEL_SAMPLE_CHAT
    },
    "fields": [...ENVELOPE_FIELDS, ...DATA_FIELDS_CHAT_AUTOMATION_DATA, ...INTEL_FIELDS_CHAT]
  },
  "tiktok.emote_chat": {
    "dataInterface": "EmoteChatAutomationData",
    "sourceInterface": "WebcastEmoteChatMessage",
    "sampleEvent": {
      "id": "sample-event",
      "type": "tiktok.emote_chat",
      "timestamp": 0,
      "user": USER_SAMPLE,
      "data": {
        "emotes": [],
        "isHistory": false,
        "method": "WebcastSampleMessage",
        "msgId": "1"
      },
      "intel": INTEL_SAMPLE_DEFAULT
    },
    "fields": [...ENVELOPE_FIELDS, ...DATA_FIELDS_EMOTE_CHAT_AUTOMATION_DATA, ...INTEL_FIELDS_USER]
  },
  "tiktok.gift": {
    "dataInterface": "GiftAutomationData",
    "sourceInterface": "WebcastGiftMessage",
    "sampleEvent": {
      "id": "sample-event",
      "type": "tiktok.gift",
      "timestamp": 0,
      "user": USER_SAMPLE,
      "data": {
        "aggregation": {
          "cumulative": 1,
          "diamonds": 1,
          "increment": 1
        },
        "comboCount": 1,
        "diamondCount": 1,
        "giftIconUrl": "sample",
        "giftId": "5655",
        "giftName": "Rose",
        "groupId": "sample",
        "isHistory": false,
        "method": "WebcastSampleMessage",
        "msgId": "1",
        "repeatCount": 1,
        "repeatEnd": false,
        "streakable": false
      },
      "intel": INTEL_SAMPLE_DEFAULT
    },
    "fields": [...ENVELOPE_FIELDS, ...DATA_FIELDS_GIFT_AUTOMATION_DATA, ...INTEL_FIELDS_USER]
  },
  "tiktok.like": {
    "dataInterface": "LikeAutomationData",
    "sourceInterface": "WebcastLikeMessage",
    "sampleEvent": {
      "id": "sample-event",
      "type": "tiktok.like",
      "timestamp": 0,
      "user": USER_SAMPLE,
      "data": {
        "aggregation": {
          "global": {
            "previous": 1,
            "total": 1
          },
          "user": {
            "previous": 1,
            "total": 1
          }
        },
        "count": 1,
        "isHistory": false,
        "method": "WebcastSampleMessage",
        "msgId": "1",
        "total": 1
      },
      "intel": INTEL_SAMPLE_DEFAULT
    },
    "fields": [...ENVELOPE_FIELDS, ...DATA_FIELDS_LIKE_AUTOMATION_DATA, ...INTEL_FIELDS_USER]
  },
  "tiktok.follow": {
    "dataInterface": "SocialAutomationData",
    "sourceInterface": "WebcastSocialMessage",
    "sampleEvent": {
      "id": "sample-event",
      "type": "tiktok.follow",
      "timestamp": 0,
      "user": USER_SAMPLE,
      "data": {
        "action": 1,
        "followCount": 1,
        "isHistory": false,
        "method": "WebcastSampleMessage",
        "msgId": "1",
        "shareCount": 1
      },
      "intel": INTEL_SAMPLE_DEFAULT
    },
    "fields": [...ENVELOPE_FIELDS, ...DATA_FIELDS_SOCIAL_AUTOMATION_DATA, ...INTEL_FIELDS_USER]
  },
  "tiktok.share": {
    "dataInterface": "SocialAutomationData",
    "sourceInterface": "WebcastSocialMessage",
    "sampleEvent": {
      "id": "sample-event",
      "type": "tiktok.share",
      "timestamp": 0,
      "user": USER_SAMPLE,
      "data": {
        "action": 3,
        "followCount": 1,
        "isHistory": false,
        "method": "WebcastSampleMessage",
        "msgId": "1",
        "shareCount": 1
      },
      "intel": INTEL_SAMPLE_DEFAULT
    },
    "fields": [...ENVELOPE_FIELDS, ...DATA_FIELDS_SOCIAL_AUTOMATION_DATA, ...INTEL_FIELDS_USER]
  },
  "tiktok.repost": {
    "dataInterface": "SocialAutomationData",
    "sourceInterface": "WebcastSocialMessage",
    "sampleEvent": {
      "id": "sample-event",
      "type": "tiktok.repost",
      "timestamp": 0,
      "user": USER_SAMPLE,
      "data": {
        "action": 4,
        "followCount": 1,
        "isHistory": false,
        "method": "WebcastSampleMessage",
        "msgId": "1",
        "shareCount": 1
      },
      "intel": INTEL_SAMPLE_DEFAULT
    },
    "fields": [...ENVELOPE_FIELDS, ...DATA_FIELDS_SOCIAL_AUTOMATION_DATA, ...INTEL_FIELDS_USER]
  },
  "tiktok.join": {
    "dataInterface": "MemberAutomationData",
    "sourceInterface": "WebcastMemberMessage",
    "sampleEvent": {
      "id": "sample-event",
      "type": "tiktok.join",
      "timestamp": 0,
      "user": USER_SAMPLE,
      "data": {
        "action": 0,
        "isHistory": false,
        "memberCount": 1,
        "method": "WebcastSampleMessage",
        "msgId": "1"
      },
      "intel": INTEL_SAMPLE_DEFAULT
    },
    "fields": [...ENVELOPE_FIELDS, ...DATA_FIELDS_MEMBER_AUTOMATION_DATA, ...INTEL_FIELDS_USER]
  },
  "tiktok.social": {
    "dataInterface": "SocialAutomationData",
    "sourceInterface": "WebcastSocialMessage",
    "sampleEvent": {
      "id": "sample-event",
      "type": "tiktok.social",
      "timestamp": 0,
      "user": USER_SAMPLE,
      "data": {
        "action": 0,
        "followCount": 1,
        "isHistory": false,
        "method": "WebcastSampleMessage",
        "msgId": "1",
        "shareCount": 1
      },
      "intel": INTEL_SAMPLE_DEFAULT
    },
    "fields": [...ENVELOPE_FIELDS, ...DATA_FIELDS_SOCIAL_AUTOMATION_DATA, ...INTEL_FIELDS_USER]
  },
  "tiktok.room_stats": {
    "dataInterface": "RoomStatsAutomationData",
    "sourceInterface": "WebcastRoomUserSeqMessage",
    "sampleEvent": {
      "id": "sample-event",
      "type": "tiktok.room_stats",
      "timestamp": 0,
      "data": {
        "anonymous": 1,
        "isHistory": false,
        "method": "WebcastSampleMessage",
        "msgId": "1",
        "popularity": 1,
        "totalUsers": 1,
        "viewers": 1
      },
      "intel": INTEL_SAMPLE_DEFAULT
    },
    "fields": [...DATA_FIELDS_ROOM_STATS_AUTOMATION_DATA, ...INTEL_FIELDS_PROCESSING]
  },
  "tiktok.connected": {
    "dataInterface": "ConnectionAutomationData",
    "sourceInterface": "ConnectionAutomationData",
    "sampleEvent": {
      "id": "sample-event",
      "type": "tiktok.connected",
      "timestamp": 0,
      "data": {
        "roomId": "sample",
        "uniqueId": "sample"
      },
      "intel": INTEL_SAMPLE_DEFAULT
    },
    "fields": [...DATA_FIELDS_CONNECTION_AUTOMATION_DATA, ...INTEL_FIELDS_PROCESSING]
  },
  "tiktok.disconnected": {
    "dataInterface": "ConnectionAutomationData",
    "sourceInterface": "ConnectionAutomationData",
    "sampleEvent": {
      "id": "sample-event",
      "type": "tiktok.disconnected",
      "timestamp": 0,
      "data": {
        "roomId": "sample",
        "uniqueId": "sample"
      },
      "intel": INTEL_SAMPLE_DEFAULT
    },
    "fields": [...DATA_FIELDS_CONNECTION_AUTOMATION_DATA, ...INTEL_FIELDS_PROCESSING]
  },
  "tiktok.subscribe": {
    "dataInterface": "SubscribeAutomationData",
    "sourceInterface": "WebcastSubNotifyMessage",
    "sampleEvent": {
      "id": "sample-event",
      "type": "tiktok.subscribe",
      "timestamp": 0,
      "user": USER_SAMPLE,
      "data": {
        "exhibitionType": 1,
        "giftSource": 1,
        "isCustom": false,
        "isHistory": false,
        "isSend": false,
        "messageDisplayStyle": 1,
        "messageType": 1,
        "method": "WebcastSampleMessage",
        "msgId": "1",
        "oldSubscribeStatus": 1,
        "packageId": "sample",
        "subMonth": 1,
        "subscribeType": 1,
        "subscribingStatus": 1
      },
      "intel": INTEL_SAMPLE_DEFAULT
    },
    "fields": [...ENVELOPE_FIELDS, ...DATA_FIELDS_SUBSCRIBE_AUTOMATION_DATA, ...INTEL_FIELDS_USER]
  },
  "tiktok.envelope": {
    "dataInterface": "EnvelopeAutomationData",
    "sourceInterface": "WebcastEnvelopeMessage",
    "sampleEvent": {
      "id": "sample-event",
      "type": "tiktok.envelope",
      "timestamp": 0,
      "data": {
        "businessType": 1,
        "createAt": "sample",
        "diamondCount": 1,
        "display": 1,
        "envelopeId": "sample",
        "envelopeIdc": "sample",
        "followShowStatus": 1,
        "isHistory": false,
        "method": "WebcastSampleMessage",
        "msgId": "1",
        "peopleCount": 1,
        "roomId": "sample",
        "sendUserAvatarUrl": "sample",
        "sendUserId": "sample",
        "sendUserName": "sample",
        "skinId": 1,
        "superFanCount": 1,
        "unpackAt": 1,
        "voteCount": 1
      },
      "intel": INTEL_SAMPLE_DEFAULT
    },
    "fields": [...DATA_FIELDS_ENVELOPE_AUTOMATION_DATA, ...INTEL_FIELDS_PROCESSING]
  },
  "tiktok.control": {
    "dataInterface": "ControlAutomationData",
    "sourceInterface": "WebcastControlMessage",
    "sampleEvent": {
      "id": "sample-event",
      "type": "tiktok.control",
      "timestamp": 0,
      "data": {
        "action": 1,
        "floatStyle": 1,
        "floatText": "sample",
        "isHistory": false,
        "kind": "sample",
        "method": "WebcastSampleMessage",
        "msgId": "1",
        "perceptionAudienceText": "sample",
        "tips": "sample"
      },
      "intel": INTEL_SAMPLE_DEFAULT
    },
    "fields": [...DATA_FIELDS_CONTROL_AUTOMATION_DATA, ...INTEL_FIELDS_PROCESSING]
  },
  "tiktok.question": {
    "dataInterface": "QuestionAutomationData",
    "sourceInterface": "WebcastQuestionNewMessage",
    "sampleEvent": {
      "id": "sample-event",
      "type": "tiktok.question",
      "timestamp": 0,
      "user": USER_SAMPLE,
      "data": {
        "answerFrom": 1,
        "answerStatus": 1,
        "content": "sample",
        "createFrom": 1,
        "createTime": 1,
        "isHistory": false,
        "method": "WebcastSampleMessage",
        "msgId": "1",
        "questionId": 1
      },
      "intel": INTEL_SAMPLE_DEFAULT
    },
    "fields": [...ENVELOPE_FIELDS, ...DATA_FIELDS_QUESTION_AUTOMATION_DATA, ...INTEL_FIELDS_USER]
  },
  "tiktok.room_pin": {
    "dataInterface": "RoomPinAutomationData",
    "sourceInterface": "WebcastRoomPinMessage",
    "sampleEvent": {
      "id": "sample-event",
      "type": "tiktok.room_pin",
      "timestamp": 0,
      "user": USER_SAMPLE,
      "data": {
        "action": 1,
        "displayDuration": 1,
        "ecStreamerKey": "sample",
        "isHistory": false,
        "method": "WebcastSampleMessage",
        "msgId": "1",
        "pinMsgId": 1,
        "pinTime": 1,
        "pinnedMethod": "sample"
      },
      "intel": INTEL_SAMPLE_DEFAULT
    },
    "fields": [...ENVELOPE_FIELDS, ...DATA_FIELDS_ROOM_PIN_AUTOMATION_DATA, ...INTEL_FIELDS_USER]
  },
  "tiktok.room_notice": {
    "dataInterface": "RoomAutomationData",
    "sourceInterface": "WebcastRoomMessage",
    "sampleEvent": {
      "id": "sample-event",
      "type": "tiktok.room_notice",
      "timestamp": 0,
      "data": {
        "content": "sample",
        "iconUrl": "sample",
        "isHistory": false,
        "isWelcome": false,
        "method": "WebcastSampleMessage",
        "msgId": "1",
        "scene": "sample",
        "schema": "sample",
        "showDurationMs": 1,
        "signature": "sample",
        "signatureVersion": "sample",
        "source": 1,
        "subScene": "sample",
        "supportLandscape": false
      },
      "intel": INTEL_SAMPLE_DEFAULT
    },
    "fields": [...DATA_FIELDS_ROOM_AUTOMATION_DATA, ...INTEL_FIELDS_PROCESSING]
  },
  "tiktok.banner": {
    "dataInterface": "BannerAutomationData",
    "sourceInterface": "WebcastInRoomBannerMessage",
    "sampleEvent": {
      "id": "sample-event",
      "type": "tiktok.banner",
      "timestamp": 0,
      "data": {
        "describe": "sample",
        "displayText": "sample",
        "isHistory": false,
        "method": "WebcastSampleMessage",
        "msgId": "1"
      },
      "intel": INTEL_SAMPLE_DEFAULT
    },
    "fields": [...DATA_FIELDS_BANNER_AUTOMATION_DATA, ...INTEL_FIELDS_PROCESSING]
  },
  "tiktok.goal_update": {
    "dataInterface": "GoalUpdateAutomationData",
    "sourceInterface": "WebcastGoalUpdateMessage",
    "sampleEvent": {
      "id": "sample-event",
      "type": "tiktok.goal_update",
      "timestamp": 0,
      "data": {
        "contributeCount": 1,
        "contributeScore": 1,
        "contributeSubgoal": {
          "giftDiamondCount": 1,
          "giftName": "sample",
          "id": 1,
          "idStr": "sample",
          "progress": 1,
          "recommendedHeader": "sample",
          "recommendedText": "sample",
          "subgoalType": 1,
          "target": 1
        },
        "contributorAvatarUrl": "sample",
        "contributorDisplayId": "sample",
        "contributorId": 1,
        "contributorIdStr": "sample",
        "giftRepeatCount": 1,
        "goalDescription": "sample",
        "goalExtra": "sample",
        "goalId": 1,
        "goalIdStr": "sample",
        "goalStatus": 1,
        "goalType": 1,
        "indicatorKey": "sample",
        "indicatorOp": 1,
        "isHistory": false,
        "method": "WebcastSampleMessage",
        "msgId": "1",
        "pinInfo": {
          "pin": false,
          "pinEndTime": 1,
          "subGoalId": 1,
          "subGoalIdStr": "sample",
          "unpin": false
        },
        "statsTotalCoins": 1,
        "statsTotalContributor": 1,
        "subGoals": [],
        "updateSource": 1
      },
      "intel": INTEL_SAMPLE_DEFAULT
    },
    "fields": [...DATA_FIELDS_GOAL_UPDATE_AUTOMATION_DATA, ...INTEL_FIELDS_PROCESSING]
  },
  "tiktok.link_mic": {
    "dataInterface": "LinkMicAutomationData",
    "sourceInterface": "WebcastLinkMicMethod",
    "sampleEvent": {
      "id": "sample-event",
      "type": "tiktok.link_mic",
      "timestamp": 0,
      "data": {
        "anchorLinkmicId": 1,
        "anchorLinkmicIdStr": "sample",
        "answer": 1,
        "channelId": 1,
        "confluenceType": 1,
        "dimension": 1,
        "duration": 1,
        "fanTicket": 1,
        "fanTicketIconType": 1,
        "fromRoomId": 1,
        "fromUserId": 1,
        "inviteType": 1,
        "inviteUid": 1,
        "isHistory": false,
        "layout": 1,
        "linkedUsers": [],
        "linkmicLayout": 1,
        "matchType": 1,
        "messageType": 1,
        "method": "WebcastSampleMessage",
        "msgId": "1",
        "prompts": "sample",
        "replyPrompts": "sample",
        "replyType": 1,
        "rivalAnchorId": 1,
        "rivalLinkmicId": 1,
        "rivalLinkmicIdStr": "sample",
        "scene": 1,
        "secApplyUid": 1,
        "secFromUserId": "sample",
        "secInviteUid": 1,
        "secToUserId": "sample",
        "showPopup": false,
        "startTime": 1,
        "startTimeMs": 1,
        "subType": 1,
        "theme": "sample",
        "tips": "sample",
        "toUserId": 1,
        "totalLinkmicFanTicket": 1,
        "userId": 1,
        "vendor": 1,
        "win": false
      },
      "intel": INTEL_SAMPLE_DEFAULT
    },
    "fields": [...DATA_FIELDS_LINK_MIC_AUTOMATION_DATA, ...INTEL_FIELDS_PROCESSING]
  }
} as const satisfies Record<string, unknown>;
