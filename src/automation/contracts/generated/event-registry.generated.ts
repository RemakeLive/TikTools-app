// THIS FILE IS GENERATED. Run bun scripts/task.ts contracts.

import {
  OPTIONAL_USER_FIELDS,
  NEUTRAL_DATA_FIELDS_CHAT_AUTOMATION_DATA,
  INTEL_FIELDS_CHAT,
  USER_SAMPLE,
  INTEL_SAMPLE_CHAT,
  NEUTRAL_DATA_FIELDS_EMOTE_CHAT_AUTOMATION_DATA,
  INTEL_FIELDS_USER,
  INTEL_SAMPLE_DEFAULT,
  DATA_FIELDS_LIVE_GIFT_AUTOMATION_DATA,
  NEUTRAL_DATA_FIELDS_LIKE_AUTOMATION_DATA,
  NEUTRAL_DATA_FIELDS_SOCIAL_AUTOMATION_DATA,
  NEUTRAL_DATA_FIELDS_MEMBER_AUTOMATION_DATA,
  NEUTRAL_DATA_FIELDS_ROOM_STATS_AUTOMATION_DATA,
  INTEL_FIELDS_PROCESSING,
  DATA_FIELDS_CONNECTION_AUTOMATION_DATA,
  DATA_FIELDS_SUBSCRIPTION_AUTOMATION_DATA,
  NEUTRAL_DATA_FIELDS_ENVELOPE_AUTOMATION_DATA,
  NEUTRAL_DATA_FIELDS_CONTROL_AUTOMATION_DATA,
  NEUTRAL_DATA_FIELDS_QUESTION_AUTOMATION_DATA,
  NEUTRAL_DATA_FIELDS_ROOM_PIN_AUTOMATION_DATA,
  NEUTRAL_DATA_FIELDS_ROOM_AUTOMATION_DATA,
  NEUTRAL_DATA_FIELDS_BANNER_AUTOMATION_DATA,
  NEUTRAL_DATA_FIELDS_GOAL_UPDATE_AUTOMATION_DATA,
  NEUTRAL_DATA_FIELDS_LINK_MIC_AUTOMATION_DATA,
  DATA_FIELDS_POINTS_AWARDED_AUTOMATION_DATA,
  DATA_FIELDS_PLUGIN_EMIT_AUTOMATION_DATA,
  DATA_FIELDS_COMPETITION_AUTOMATION_DATA,
} from './event-fields.generated.ts';

export const EVENT_REGISTRY_VERSION = 12 as const;

export const GENERATED_EVENT_REGISTRY = {
  "version": 12,
  "generatedBy": "tiktools-core automation contracts",
  "generatedFrom": [
    "crates/tiktools-contracts/src",
    "src/automation/contracts/generated/automation-events.schema.json"
  ],
  "events": {
    "live.chat": {
      "dataInterface": "ChatAutomationData",
      "sourceInterface": "ChatAutomationData",
      "sampleEvent": {
        "id": "sample-event",
        "type": "live.chat",
        "timestamp": 0,
        "user": USER_SAMPLE,
        "data": {
          "args": "sample",
          "command": "sample",
          "comment": "Hello there",
          "emotes": [],
          "isHistory": false,
          "method": "live.chat",
          "msgId": "1",
          "prefix": "sample"
        },
        "intel": INTEL_SAMPLE_CHAT
      },
      "fields": [...OPTIONAL_USER_FIELDS, ...NEUTRAL_DATA_FIELDS_CHAT_AUTOMATION_DATA, ...INTEL_FIELDS_CHAT]
    },
    "live.emote_chat": {
      "dataInterface": "EmoteChatAutomationData",
      "sourceInterface": "EmoteChatAutomationData",
      "sampleEvent": {
        "id": "sample-event",
        "type": "live.emote_chat",
        "timestamp": 0,
        "user": USER_SAMPLE,
        "data": {
          "emotes": [],
          "isHistory": false,
          "method": "live.emote_chat",
          "msgId": "1"
        },
        "intel": INTEL_SAMPLE_DEFAULT
      },
      "fields": [...OPTIONAL_USER_FIELDS, ...NEUTRAL_DATA_FIELDS_EMOTE_CHAT_AUTOMATION_DATA, ...INTEL_FIELDS_USER]
    },
    "live.gift": {
      "dataInterface": "LiveGiftAutomationData",
      "sourceInterface": "LiveGiftAutomationData",
      "sampleEvent": {
        "id": "sample-event",
        "type": "live.gift",
        "timestamp": 0,
        "user": USER_SAMPLE,
        "data": {
          "aggregation": {
            "cumulative": 1,
            "diamonds": 1,
            "increment": 1
          },
          "amount": "1.00",
          "comboCount": 1,
          "diamondCount": 0,
          "giftIconUrl": "sample",
          "giftId": "demo-gift",
          "giftName": "Demo gift",
          "groupId": "sample",
          "isHistory": false,
          "method": "live.gift",
          "msgId": "1",
          "repeatCount": 1,
          "repeatEnd": true,
          "streakable": false,
          "unit": "credits"
        },
        "intel": INTEL_SAMPLE_DEFAULT
      },
      "fields": [...OPTIONAL_USER_FIELDS, ...DATA_FIELDS_LIVE_GIFT_AUTOMATION_DATA, ...INTEL_FIELDS_USER]
    },
    "live.like": {
      "dataInterface": "LikeAutomationData",
      "sourceInterface": "LikeAutomationData",
      "sampleEvent": {
        "id": "sample-event",
        "type": "live.like",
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
          "method": "live.like",
          "msgId": "1",
          "total": 1
        },
        "intel": INTEL_SAMPLE_DEFAULT
      },
      "fields": [...OPTIONAL_USER_FIELDS, ...NEUTRAL_DATA_FIELDS_LIKE_AUTOMATION_DATA, ...INTEL_FIELDS_USER]
    },
    "live.follow": {
      "dataInterface": "SocialAutomationData",
      "sourceInterface": "SocialAutomationData",
      "sampleEvent": {
        "id": "sample-event",
        "type": "live.follow",
        "timestamp": 0,
        "user": USER_SAMPLE,
        "data": {
          "action": 1,
          "followCount": 1,
          "isHistory": false,
          "method": "live.follow",
          "msgId": "1",
          "shareCount": 1
        },
        "intel": INTEL_SAMPLE_DEFAULT
      },
      "fields": [...OPTIONAL_USER_FIELDS, ...NEUTRAL_DATA_FIELDS_SOCIAL_AUTOMATION_DATA, ...INTEL_FIELDS_USER]
    },
    "live.share": {
      "dataInterface": "SocialAutomationData",
      "sourceInterface": "SocialAutomationData",
      "sampleEvent": {
        "id": "sample-event",
        "type": "live.share",
        "timestamp": 0,
        "user": USER_SAMPLE,
        "data": {
          "action": 2,
          "followCount": 1,
          "isHistory": false,
          "method": "live.share",
          "msgId": "1",
          "shareCount": 1
        },
        "intel": INTEL_SAMPLE_DEFAULT
      },
      "fields": [...OPTIONAL_USER_FIELDS, ...NEUTRAL_DATA_FIELDS_SOCIAL_AUTOMATION_DATA, ...INTEL_FIELDS_USER]
    },
    "live.repost": {
      "dataInterface": "SocialAutomationData",
      "sourceInterface": "SocialAutomationData",
      "sampleEvent": {
        "id": "sample-event",
        "type": "live.repost",
        "timestamp": 0,
        "user": USER_SAMPLE,
        "data": {
          "action": 4,
          "followCount": 1,
          "isHistory": false,
          "method": "live.repost",
          "msgId": "1",
          "shareCount": 1
        },
        "intel": INTEL_SAMPLE_DEFAULT
      },
      "fields": [...OPTIONAL_USER_FIELDS, ...NEUTRAL_DATA_FIELDS_SOCIAL_AUTOMATION_DATA, ...INTEL_FIELDS_USER]
    },
    "live.join": {
      "dataInterface": "MemberAutomationData",
      "sourceInterface": "MemberAutomationData",
      "sampleEvent": {
        "id": "sample-event",
        "type": "live.join",
        "timestamp": 0,
        "user": USER_SAMPLE,
        "data": {
          "action": 0,
          "isHistory": false,
          "memberCount": 1,
          "method": "live.join",
          "msgId": "1"
        },
        "intel": INTEL_SAMPLE_DEFAULT
      },
      "fields": [...OPTIONAL_USER_FIELDS, ...NEUTRAL_DATA_FIELDS_MEMBER_AUTOMATION_DATA, ...INTEL_FIELDS_USER]
    },
    "live.social": {
      "dataInterface": "SocialAutomationData",
      "sourceInterface": "SocialAutomationData",
      "sampleEvent": {
        "id": "sample-event",
        "type": "live.social",
        "timestamp": 0,
        "user": USER_SAMPLE,
        "data": {
          "action": 0,
          "followCount": 1,
          "isHistory": false,
          "method": "live.social",
          "msgId": "1",
          "shareCount": 1
        },
        "intel": INTEL_SAMPLE_DEFAULT
      },
      "fields": [...OPTIONAL_USER_FIELDS, ...NEUTRAL_DATA_FIELDS_SOCIAL_AUTOMATION_DATA, ...INTEL_FIELDS_USER]
    },
    "live.room_stats": {
      "dataInterface": "RoomStatsAutomationData",
      "sourceInterface": "RoomStatsAutomationData",
      "sampleEvent": {
        "id": "sample-event",
        "type": "live.room_stats",
        "timestamp": 0,
        "data": {
          "anonymous": 1,
          "isHistory": false,
          "method": "live.room_stats",
          "msgId": "1",
          "popularity": 1,
          "totalUsers": 1,
          "viewers": 1
        },
        "intel": INTEL_SAMPLE_DEFAULT
      },
      "fields": [...NEUTRAL_DATA_FIELDS_ROOM_STATS_AUTOMATION_DATA, ...INTEL_FIELDS_PROCESSING]
    },
    "live.connected": {
      "dataInterface": "ConnectionAutomationData",
      "sourceInterface": "ConnectionAutomationData",
      "sampleEvent": {
        "id": "sample-event",
        "type": "live.connected",
        "timestamp": 0,
        "data": {
          "roomId": "sample",
          "uniqueId": "sample"
        },
        "intel": INTEL_SAMPLE_DEFAULT
      },
      "fields": [...DATA_FIELDS_CONNECTION_AUTOMATION_DATA, ...INTEL_FIELDS_PROCESSING]
    },
    "live.disconnected": {
      "dataInterface": "ConnectionAutomationData",
      "sourceInterface": "ConnectionAutomationData",
      "sampleEvent": {
        "id": "sample-event",
        "type": "live.disconnected",
        "timestamp": 0,
        "data": {
          "roomId": "sample",
          "uniqueId": "sample"
        },
        "intel": INTEL_SAMPLE_DEFAULT
      },
      "fields": [...DATA_FIELDS_CONNECTION_AUTOMATION_DATA, ...INTEL_FIELDS_PROCESSING]
    },
    "live.subscription": {
      "dataInterface": "SubscriptionAutomationData",
      "sourceInterface": "SubscriptionAutomationData",
      "sampleEvent": {
        "id": "sample-event",
        "type": "live.subscription",
        "timestamp": 0,
        "user": USER_SAMPLE,
        "data": {
          "action": 3,
          "gifted": false,
          "isHistory": false,
          "memberCount": 1,
          "method": "live.subscription",
          "months": 1,
          "msgId": "1",
          "tier": "sample"
        },
        "intel": INTEL_SAMPLE_DEFAULT
      },
      "fields": [...OPTIONAL_USER_FIELDS, ...DATA_FIELDS_SUBSCRIPTION_AUTOMATION_DATA, ...INTEL_FIELDS_USER]
    },
    "live.envelope": {
      "dataInterface": "EnvelopeAutomationData",
      "sourceInterface": "EnvelopeAutomationData",
      "sampleEvent": {
        "id": "sample-event",
        "type": "live.envelope",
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
          "method": "live.envelope",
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
      "fields": [...NEUTRAL_DATA_FIELDS_ENVELOPE_AUTOMATION_DATA, ...INTEL_FIELDS_PROCESSING]
    },
    "live.control": {
      "dataInterface": "ControlAutomationData",
      "sourceInterface": "ControlAutomationData",
      "sampleEvent": {
        "id": "sample-event",
        "type": "live.control",
        "timestamp": 0,
        "data": {
          "action": 1,
          "floatStyle": 1,
          "floatText": "sample",
          "isHistory": false,
          "kind": "sample",
          "method": "live.control",
          "msgId": "1",
          "perceptionAudienceText": "sample",
          "tips": "sample"
        },
        "intel": INTEL_SAMPLE_DEFAULT
      },
      "fields": [...NEUTRAL_DATA_FIELDS_CONTROL_AUTOMATION_DATA, ...INTEL_FIELDS_PROCESSING]
    },
    "live.question": {
      "dataInterface": "QuestionAutomationData",
      "sourceInterface": "QuestionAutomationData",
      "sampleEvent": {
        "id": "sample-event",
        "type": "live.question",
        "timestamp": 0,
        "user": USER_SAMPLE,
        "data": {
          "answerFrom": 1,
          "answerStatus": 1,
          "content": "sample",
          "createFrom": 1,
          "createTime": 1,
          "isHistory": false,
          "method": "live.question",
          "msgId": "1",
          "questionId": 1
        },
        "intel": INTEL_SAMPLE_DEFAULT
      },
      "fields": [...OPTIONAL_USER_FIELDS, ...NEUTRAL_DATA_FIELDS_QUESTION_AUTOMATION_DATA, ...INTEL_FIELDS_USER]
    },
    "live.room_pin": {
      "dataInterface": "RoomPinAutomationData",
      "sourceInterface": "RoomPinAutomationData",
      "sampleEvent": {
        "id": "sample-event",
        "type": "live.room_pin",
        "timestamp": 0,
        "user": USER_SAMPLE,
        "data": {
          "action": 1,
          "displayDuration": 1,
          "ecStreamerKey": "sample",
          "isHistory": false,
          "method": "live.room_pin",
          "msgId": "1",
          "pinMsgId": 1,
          "pinTime": 1,
          "pinnedMethod": "sample"
        },
        "intel": INTEL_SAMPLE_DEFAULT
      },
      "fields": [...OPTIONAL_USER_FIELDS, ...NEUTRAL_DATA_FIELDS_ROOM_PIN_AUTOMATION_DATA, ...INTEL_FIELDS_USER]
    },
    "live.room_notice": {
      "dataInterface": "RoomAutomationData",
      "sourceInterface": "RoomAutomationData",
      "sampleEvent": {
        "id": "sample-event",
        "type": "live.room_notice",
        "timestamp": 0,
        "data": {
          "content": "sample",
          "iconUrl": "sample",
          "isHistory": false,
          "isWelcome": false,
          "method": "live.room_notice",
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
      "fields": [...NEUTRAL_DATA_FIELDS_ROOM_AUTOMATION_DATA, ...INTEL_FIELDS_PROCESSING]
    },
    "live.banner": {
      "dataInterface": "BannerAutomationData",
      "sourceInterface": "BannerAutomationData",
      "sampleEvent": {
        "id": "sample-event",
        "type": "live.banner",
        "timestamp": 0,
        "data": {
          "describe": "sample",
          "displayText": "sample",
          "isHistory": false,
          "method": "live.banner",
          "msgId": "1"
        },
        "intel": INTEL_SAMPLE_DEFAULT
      },
      "fields": [...NEUTRAL_DATA_FIELDS_BANNER_AUTOMATION_DATA, ...INTEL_FIELDS_PROCESSING]
    },
    "live.goal_update": {
      "dataInterface": "GoalUpdateAutomationData",
      "sourceInterface": "GoalUpdateAutomationData",
      "sampleEvent": {
        "id": "sample-event",
        "type": "live.goal_update",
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
          "method": "live.goal_update",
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
      "fields": [...NEUTRAL_DATA_FIELDS_GOAL_UPDATE_AUTOMATION_DATA, ...INTEL_FIELDS_PROCESSING]
    },
    "live.link_mic": {
      "dataInterface": "LinkMicAutomationData",
      "sourceInterface": "LinkMicAutomationData",
      "sampleEvent": {
        "id": "sample-event",
        "type": "live.link_mic",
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
          "method": "live.link_mic",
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
      "fields": [...NEUTRAL_DATA_FIELDS_LINK_MIC_AUTOMATION_DATA, ...INTEL_FIELDS_PROCESSING]
    },
    "points.awarded": {
      "dataInterface": "PointsAwardedAutomationData",
      "sourceInterface": "PointsAwardedAutomationData",
      "sampleEvent": {
        "id": "sample-event",
        "type": "points.awarded",
        "timestamp": 0,
        "data": {
          "currencyName": "sample",
          "delta": 1,
          "level": 1,
          "reason": "sample",
          "totalPoints": 1,
          "uniqueId": "sample"
        },
        "intel": INTEL_SAMPLE_DEFAULT
      },
      "fields": [...DATA_FIELDS_POINTS_AWARDED_AUTOMATION_DATA, ...INTEL_FIELDS_PROCESSING]
    },
    "plugin.emit": {
      "dataInterface": "PluginEmitAutomationData",
      "sourceInterface": "PluginEmitAutomationData",
      "sampleEvent": {
        "id": "sample-event",
        "type": "plugin.emit",
        "timestamp": 0,
        "data": {
          "depth": 0,
          "emitType": "plugin.sample",
          "payload": {}
        },
        "intel": INTEL_SAMPLE_DEFAULT
      },
      "fields": [...DATA_FIELDS_PLUGIN_EMIT_AUTOMATION_DATA, ...INTEL_FIELDS_PROCESSING]
    },
    "competition.started": {
      "dataInterface": "CompetitionAutomationData",
      "sourceInterface": "CompetitionAutomationData",
      "sampleEvent": {
        "id": "sample-event",
        "type": "competition.started",
        "timestamp": 0,
        "data": {
          "actionId": "sample",
          "actionStatus": "pending",
          "competitionId": "sample",
          "creatorId": "sample",
          "generation": 1,
          "optionId": "sample",
          "rankingId": "sample",
          "roomId": "sample",
          "selectionId": "sample",
          "selectionMode": "highest_score",
          "winnerId": "sample",
          "winnerScore": 1
        },
        "intel": INTEL_SAMPLE_DEFAULT
      },
      "fields": [...DATA_FIELDS_COMPETITION_AUTOMATION_DATA, ...INTEL_FIELDS_PROCESSING]
    },
    "competition.paused": {
      "dataInterface": "CompetitionAutomationData",
      "sourceInterface": "CompetitionAutomationData",
      "sampleEvent": {
        "id": "sample-event",
        "type": "competition.paused",
        "timestamp": 0,
        "data": {
          "actionId": "sample",
          "actionStatus": "pending",
          "competitionId": "sample",
          "creatorId": "sample",
          "generation": 1,
          "optionId": "sample",
          "rankingId": "sample",
          "roomId": "sample",
          "selectionId": "sample",
          "selectionMode": "highest_score",
          "winnerId": "sample",
          "winnerScore": 1
        },
        "intel": INTEL_SAMPLE_DEFAULT
      },
      "fields": [...DATA_FIELDS_COMPETITION_AUTOMATION_DATA, ...INTEL_FIELDS_PROCESSING]
    },
    "competition.resumed": {
      "dataInterface": "CompetitionAutomationData",
      "sourceInterface": "CompetitionAutomationData",
      "sampleEvent": {
        "id": "sample-event",
        "type": "competition.resumed",
        "timestamp": 0,
        "data": {
          "actionId": "sample",
          "actionStatus": "pending",
          "competitionId": "sample",
          "creatorId": "sample",
          "generation": 1,
          "optionId": "sample",
          "rankingId": "sample",
          "roomId": "sample",
          "selectionId": "sample",
          "selectionMode": "highest_score",
          "winnerId": "sample",
          "winnerScore": 1
        },
        "intel": INTEL_SAMPLE_DEFAULT
      },
      "fields": [...DATA_FIELDS_COMPETITION_AUTOMATION_DATA, ...INTEL_FIELDS_PROCESSING]
    },
    "competition.cancelled": {
      "dataInterface": "CompetitionAutomationData",
      "sourceInterface": "CompetitionAutomationData",
      "sampleEvent": {
        "id": "sample-event",
        "type": "competition.cancelled",
        "timestamp": 0,
        "data": {
          "actionId": "sample",
          "actionStatus": "pending",
          "competitionId": "sample",
          "creatorId": "sample",
          "generation": 1,
          "optionId": "sample",
          "rankingId": "sample",
          "roomId": "sample",
          "selectionId": "sample",
          "selectionMode": "highest_score",
          "winnerId": "sample",
          "winnerScore": 1
        },
        "intel": INTEL_SAMPLE_DEFAULT
      },
      "fields": [...DATA_FIELDS_COMPETITION_AUTOMATION_DATA, ...INTEL_FIELDS_PROCESSING]
    },
    "competition.finished": {
      "dataInterface": "CompetitionAutomationData",
      "sourceInterface": "CompetitionAutomationData",
      "sampleEvent": {
        "id": "sample-event",
        "type": "competition.finished",
        "timestamp": 0,
        "data": {
          "actionId": "sample",
          "actionStatus": "pending",
          "competitionId": "sample",
          "creatorId": "sample",
          "generation": 1,
          "optionId": "sample",
          "rankingId": "sample",
          "roomId": "sample",
          "selectionId": "sample",
          "selectionMode": "highest_score",
          "winnerId": "sample",
          "winnerScore": 1
        },
        "intel": INTEL_SAMPLE_DEFAULT
      },
      "fields": [...DATA_FIELDS_COMPETITION_AUTOMATION_DATA, ...INTEL_FIELDS_PROCESSING]
    },
    "competition.winner.selected": {
      "dataInterface": "CompetitionAutomationData",
      "sourceInterface": "CompetitionAutomationData",
      "sampleEvent": {
        "id": "sample-event",
        "type": "competition.winner.selected",
        "timestamp": 0,
        "data": {
          "actionId": "sample",
          "actionStatus": "pending",
          "competitionId": "sample",
          "creatorId": "sample",
          "generation": 1,
          "optionId": "sample",
          "rankingId": "sample",
          "roomId": "sample",
          "selectionId": "sample",
          "selectionMode": "highest_score",
          "winnerId": "sample",
          "winnerScore": 1
        },
        "intel": INTEL_SAMPLE_DEFAULT
      },
      "fields": [...DATA_FIELDS_COMPETITION_AUTOMATION_DATA, ...INTEL_FIELDS_PROCESSING]
    },
    "competition.action.completed": {
      "dataInterface": "CompetitionAutomationData",
      "sourceInterface": "CompetitionAutomationData",
      "sampleEvent": {
        "id": "sample-event",
        "type": "competition.action.completed",
        "timestamp": 0,
        "data": {
          "actionId": "sample",
          "actionStatus": "pending",
          "competitionId": "sample",
          "creatorId": "sample",
          "generation": 1,
          "optionId": "sample",
          "rankingId": "sample",
          "roomId": "sample",
          "selectionId": "sample",
          "selectionMode": "highest_score",
          "winnerId": "sample",
          "winnerScore": 1
        },
        "intel": INTEL_SAMPLE_DEFAULT
      },
      "fields": [...DATA_FIELDS_COMPETITION_AUTOMATION_DATA, ...INTEL_FIELDS_PROCESSING]
    },
    "competition.action.failed": {
      "dataInterface": "CompetitionAutomationData",
      "sourceInterface": "CompetitionAutomationData",
      "sampleEvent": {
        "id": "sample-event",
        "type": "competition.action.failed",
        "timestamp": 0,
        "data": {
          "actionId": "sample",
          "actionStatus": "pending",
          "competitionId": "sample",
          "creatorId": "sample",
          "generation": 1,
          "optionId": "sample",
          "rankingId": "sample",
          "roomId": "sample",
          "selectionId": "sample",
          "selectionMode": "highest_score",
          "winnerId": "sample",
          "winnerScore": 1
        },
        "intel": INTEL_SAMPLE_DEFAULT
      },
      "fields": [...DATA_FIELDS_COMPETITION_AUTOMATION_DATA, ...INTEL_FIELDS_PROCESSING]
    }
  }
} as const satisfies Record<string, unknown>;
