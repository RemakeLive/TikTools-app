use super::method as live_method;

/// How a normalized JSON value derives from its protobuf source field.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SourceTransform {
    /// Value passes through unchanged (string stays string, integer stays integer).
    Native,
    /// Normalized `u64` rendered as a decimal string. The `u64` is the
    /// `ttl-live-events` normalized intermediate (`count()` clamps the raw
    /// protobuf integer at zero); the raw descriptor type is usually `int64`
    /// and is recorded separately as `protobufType`.
    U64ToString,
    /// Normalized integer rendered as a decimal string.
    IntegerToString,
    /// Non-zero integer becomes `true`.
    NonzeroToBoolean,
    /// Signed protobuf integer clamped at zero into an unsigned count.
    NormalizedUnsigned,
    /// Repeated protobuf messages normalized into a bounded DTO array.
    NormalizedMessageArray,
}

impl SourceTransform {
    /// Kebab-case name used in `x-native-source` and the TS registry.
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Native => "native",
            Self::U64ToString => "u64-to-string",
            Self::IntegerToString => "integer-to-string",
            Self::NonzeroToBoolean => "nonzero-to-boolean",
            Self::NormalizedUnsigned => "normalized-unsigned",
            Self::NormalizedMessageArray => "normalized-message-array",
        }
    }
}

/// One RemakeLive Studio field's projection from its protobuf source.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(super) struct Projection {
    /// `$defs` entry the field belongs to, e.g. `GiftAutomationData`.
    pub(super) contract: &'static str,
    /// camelCase JSON key, e.g. `giftId`.
    pub(super) field: &'static str,
    /// Vendor method as it appears on the wire.
    pub(super) method: &'static str,
    /// Dotted protobuf path, e.g. `gift.name` for the nested gift detail.
    pub(super) path: &'static str,
    pub(super) transform: SourceTransform,
    /// Expected schemars JSON type: `string`, `boolean`, or `integer`.
    pub(super) json_type: &'static str,
}

const fn proj(
    contract: &'static str,
    field: &'static str,
    method: &'static str,
    path: &'static str,
    transform: SourceTransform,
    json_type: &'static str,
) -> Projection {
    Projection {
        contract,
        field,
        method,
        path,
        transform,
        json_type,
    }
}

/// The full RemakeLive Studio-field <- protobuf-source projection table.
///
/// RemakeLive Studio-only fields (`method`, `msgId`, `isHistory`, `streakable`,
/// `giftIconUrl`) are deliberately absent: they must never claim provenance.
#[rustfmt::skip]
pub(super) const PROJECTIONS: &[Projection] = &[
    // ChatAutomationData <- WebcastChatMessage
    proj("ChatAutomationData", "comment", live_method::CHAT, "content", SourceTransform::Native, "string"),
    proj("ChatAutomationData", "emotes", live_method::CHAT, "emotes", SourceTransform::NormalizedMessageArray, "array"),
    proj("EmoteChatAutomationData", "emotes", live_method::EMOTE_CHAT, "emote_list", SourceTransform::NormalizedMessageArray, "array"),
    // GiftAutomationData <- WebcastGiftMessage
    proj("GiftAutomationData", "giftId", live_method::GIFT, "gift_id", SourceTransform::U64ToString, "string"),
    proj("GiftAutomationData", "giftName", live_method::GIFT, "gift.name", SourceTransform::Native, "string"),
    proj("GiftAutomationData", "diamondCount", live_method::GIFT, "gift.diamond_count", SourceTransform::NormalizedUnsigned, "integer"),
    proj("GiftAutomationData", "repeatCount", live_method::GIFT, "repeat_count", SourceTransform::NormalizedUnsigned, "integer"),
    proj("GiftAutomationData", "comboCount", live_method::GIFT, "combo_count", SourceTransform::NormalizedUnsigned, "integer"),
    proj("GiftAutomationData", "groupId", live_method::GIFT, "group_id", SourceTransform::IntegerToString, "string"),
    proj("GiftAutomationData", "repeatEnd", live_method::GIFT, "repeat_end", SourceTransform::NonzeroToBoolean, "boolean"),
    // LikeAutomationData <- WebcastLikeMessage
    proj("LikeAutomationData", "count", live_method::LIKE, "count", SourceTransform::NormalizedUnsigned, "integer"),
    proj("LikeAutomationData", "total", live_method::LIKE, "total", SourceTransform::NormalizedUnsigned, "integer"),
    // SocialAutomationData <- WebcastSocialMessage
    proj("SocialAutomationData", "action", live_method::SOCIAL, "action", SourceTransform::Native, "integer"),
    proj("SocialAutomationData", "followCount", live_method::SOCIAL, "follow_count", SourceTransform::NormalizedUnsigned, "integer"),
    proj("SocialAutomationData", "shareCount", live_method::SOCIAL, "share_count", SourceTransform::NormalizedUnsigned, "integer"),
    // MemberAutomationData <- WebcastMemberMessage
    proj("MemberAutomationData", "memberCount", live_method::MEMBER, "member_count", SourceTransform::NormalizedUnsigned, "integer"),
    proj("MemberAutomationData", "action", live_method::MEMBER, "action", SourceTransform::Native, "integer"),
    // RoomStatsAutomationData <- WebcastRoomUserSeqMessage. `viewers` is the
    // normalized `total`; the raw name never leaks into the contract.
    proj("RoomStatsAutomationData", "viewers", live_method::ROOM_USER, "total", SourceTransform::NormalizedUnsigned, "integer"),
    proj("RoomStatsAutomationData", "totalUsers", live_method::ROOM_USER, "total_user", SourceTransform::NormalizedUnsigned, "integer"),
    proj("RoomStatsAutomationData", "popularity", live_method::ROOM_USER, "popularity", SourceTransform::NormalizedUnsigned, "integer"),
    proj("RoomStatsAutomationData", "anonymous", live_method::ROOM_USER, "anonymous", SourceTransform::NormalizedUnsigned, "integer"),
    // SubscribeAutomationData <- WebcastSubNotifyMessage
    proj("SubscribeAutomationData", "subMonth", live_method::SUBSCRIBE, "sub_month", SourceTransform::NormalizedUnsigned, "integer"),
    proj("SubscribeAutomationData", "subscribeType", live_method::SUBSCRIBE, "subscribe_type", SourceTransform::Native, "integer"),
    proj("SubscribeAutomationData", "oldSubscribeStatus", live_method::SUBSCRIBE, "old_subscribe_status", SourceTransform::Native, "integer"),
    proj("SubscribeAutomationData", "subscribingStatus", live_method::SUBSCRIBE, "subscribing_status", SourceTransform::Native, "integer"),
    proj("SubscribeAutomationData", "exhibitionType", live_method::SUBSCRIBE, "exhibition_type", SourceTransform::Native, "integer"),
    proj("SubscribeAutomationData", "messageType", live_method::SUBSCRIBE, "message_type", SourceTransform::Native, "integer"),
    proj("SubscribeAutomationData", "giftSource", live_method::SUBSCRIBE, "gift_source", SourceTransform::Native, "integer"),
    proj("SubscribeAutomationData", "messageDisplayStyle", live_method::SUBSCRIBE, "message_display_style", SourceTransform::Native, "integer"),
    proj("SubscribeAutomationData", "isSend", live_method::SUBSCRIBE, "is_send", SourceTransform::Native, "boolean"),
    proj("SubscribeAutomationData", "isCustom", live_method::SUBSCRIBE, "is_custom", SourceTransform::Native, "boolean"),
    proj("SubscribeAutomationData", "packageId", live_method::SUBSCRIBE, "package_id", SourceTransform::Native, "string"),
    // EnvelopeAutomationData <- WebcastEnvelopeMessage. Every field except
    // the top-level `display` lives in the nested `envelope_info` detail
    // block; `sendUserAvatarUrl` is a derived first-usable-URL pick from an
    // ImageModel, so it claims no provenance like `giftIconUrl`.
    proj("EnvelopeAutomationData", "envelopeId", live_method::ENVELOPE, "envelope_info.envelope_id", SourceTransform::Native, "string"),
    proj("EnvelopeAutomationData", "envelopeIdc", live_method::ENVELOPE, "envelope_info.envelope_idc", SourceTransform::Native, "string"),
    proj("EnvelopeAutomationData", "businessType", live_method::ENVELOPE, "envelope_info.business_type", SourceTransform::Native, "integer"),
    proj("EnvelopeAutomationData", "display", live_method::ENVELOPE, "display", SourceTransform::Native, "integer"),
    proj("EnvelopeAutomationData", "diamondCount", live_method::ENVELOPE, "envelope_info.diamond_count", SourceTransform::NormalizedUnsigned, "integer"),
    proj("EnvelopeAutomationData", "peopleCount", live_method::ENVELOPE, "envelope_info.people_count", SourceTransform::NormalizedUnsigned, "integer"),
    proj("EnvelopeAutomationData", "unpackAt", live_method::ENVELOPE, "envelope_info.unpack_at", SourceTransform::Native, "integer"),
    proj("EnvelopeAutomationData", "sendUserName", live_method::ENVELOPE, "envelope_info.send_user_name", SourceTransform::Native, "string"),
    proj("EnvelopeAutomationData", "sendUserId", live_method::ENVELOPE, "envelope_info.send_user_id", SourceTransform::Native, "string"),
    proj("EnvelopeAutomationData", "createAt", live_method::ENVELOPE, "envelope_info.create_at", SourceTransform::Native, "string"),
    proj("EnvelopeAutomationData", "roomId", live_method::ENVELOPE, "envelope_info.room_id", SourceTransform::Native, "string"),
    proj("EnvelopeAutomationData", "followShowStatus", live_method::ENVELOPE, "envelope_info.follow_show_status", SourceTransform::Native, "integer"),
    proj("EnvelopeAutomationData", "skinId", live_method::ENVELOPE, "envelope_info.skin_id", SourceTransform::Native, "integer"),
    proj("EnvelopeAutomationData", "voteCount", live_method::ENVELOPE, "envelope_info.vote_count", SourceTransform::NormalizedUnsigned, "integer"),
    proj("EnvelopeAutomationData", "superFanCount", live_method::ENVELOPE, "envelope_info.super_fan_count", SourceTransform::NormalizedUnsigned, "integer"),
    // ControlAutomationData <- WebcastControlMessage. `kind` is classified
    // from `action` by the canonical classifier and `floatText` /
    // `perceptionAudienceText` are rendered Text blocks; neither claims
    // protobuf provenance.
    proj("ControlAutomationData", "action", live_method::CONTROL, "action", SourceTransform::Native, "integer"),
    proj("ControlAutomationData", "tips", live_method::CONTROL, "tips", SourceTransform::Native, "string"),
    proj("ControlAutomationData", "floatStyle", live_method::CONTROL, "float_style", SourceTransform::Native, "integer"),
    // QuestionAutomationData <- WebcastQuestionNewMessage (`data` block)
    proj("QuestionAutomationData", "questionId", live_method::QUESTION, "data.question_id", SourceTransform::Native, "integer"),
    proj("QuestionAutomationData", "content", live_method::QUESTION, "data.content", SourceTransform::Native, "string"),
    proj("QuestionAutomationData", "answerStatus", live_method::QUESTION, "data.answer_status", SourceTransform::Native, "integer"),
    proj("QuestionAutomationData", "createTime", live_method::QUESTION, "data.create_time", SourceTransform::Native, "integer"),
    proj("QuestionAutomationData", "createFrom", live_method::QUESTION, "data.create_from", SourceTransform::Native, "integer"),
    proj("QuestionAutomationData", "answerFrom", live_method::QUESTION, "data.answer_from", SourceTransform::Native, "integer"),
    // RoomPinAutomationData <- WebcastRoomPinMessage. The nested pinned
    // message is deliberately not projected: the contract carries only the
    // pin scalars.
    proj("RoomPinAutomationData", "action", live_method::ROOM_PIN, "action", SourceTransform::Native, "integer"),
    proj("RoomPinAutomationData", "pinnedMethod", live_method::ROOM_PIN, "method", SourceTransform::Native, "string"),
    proj("RoomPinAutomationData", "pinTime", live_method::ROOM_PIN, "pin_time", SourceTransform::Native, "integer"),
    proj("RoomPinAutomationData", "displayDuration", live_method::ROOM_PIN, "display_duration", SourceTransform::Native, "integer"),
    proj("RoomPinAutomationData", "pinMsgId", live_method::ROOM_PIN, "pin_msg_id", SourceTransform::Native, "integer"),
    proj("RoomPinAutomationData", "ecStreamerKey", live_method::ROOM_PIN, "ec_streamer_key", SourceTransform::Native, "string"),
    // RoomAutomationData <- WebcastRoomMessage. `supportLandscape` maps the
    // schema's misspelled `supprot_landscape`; `iconUrl` is a derived
    // first-usable-URL pick and claims no provenance.
    proj("RoomAutomationData", "content", live_method::ROOM, "content", SourceTransform::Native, "string"),
    proj("RoomAutomationData", "source", live_method::ROOM, "source", SourceTransform::Native, "integer"),
    proj("RoomAutomationData", "scene", live_method::ROOM, "scene", SourceTransform::Native, "string"),
    proj("RoomAutomationData", "subScene", live_method::ROOM, "sub_scene", SourceTransform::Native, "string"),
    proj("RoomAutomationData", "isWelcome", live_method::ROOM, "is_welcome", SourceTransform::Native, "boolean"),
    proj("RoomAutomationData", "supportLandscape", live_method::ROOM, "supprot_landscape", SourceTransform::Native, "boolean"),
    proj("RoomAutomationData", "showDurationMs", live_method::ROOM, "show_duration_ms", SourceTransform::Native, "integer"),
    proj("RoomAutomationData", "schema", live_method::ROOM, "schema", SourceTransform::Native, "string"),
    proj("RoomAutomationData", "signature", live_method::ROOM, "signature", SourceTransform::Native, "string"),
    proj("RoomAutomationData", "signatureVersion", live_method::ROOM, "signature_version", SourceTransform::Native, "string"),
    // BannerAutomationData <- WebcastInRoomBannerMessage. `displayText` is a
    // rendered Text block from `common`, so it claims no provenance.
    proj("BannerAutomationData", "describe", live_method::IN_ROOM_BANNER, "common.describe", SourceTransform::Native, "string"),
    // GoalUpdateAutomationData <- WebcastGoalUpdateMessage. The nested
    // single-message blocks (`contributeSubgoal`, `pinInfo`) and the derived
    // `contributorAvatarUrl` claim no provenance; `subGoals` is a repeated
    // message normalized into a bounded DTO array.
    proj("GoalUpdateAutomationData", "contributorId", live_method::GOAL_UPDATE, "contributor_id", SourceTransform::Native, "integer"),
    proj("GoalUpdateAutomationData", "contributorIdStr", live_method::GOAL_UPDATE, "contributor_id_str", SourceTransform::Native, "string"),
    proj("GoalUpdateAutomationData", "contributorDisplayId", live_method::GOAL_UPDATE, "contributor_display_id", SourceTransform::Native, "string"),
    proj("GoalUpdateAutomationData", "contributeCount", live_method::GOAL_UPDATE, "contribute_count", SourceTransform::NormalizedUnsigned, "integer"),
    proj("GoalUpdateAutomationData", "contributeScore", live_method::GOAL_UPDATE, "contribute_score", SourceTransform::NormalizedUnsigned, "integer"),
    proj("GoalUpdateAutomationData", "giftRepeatCount", live_method::GOAL_UPDATE, "gift_repeat_count", SourceTransform::NormalizedUnsigned, "integer"),
    proj("GoalUpdateAutomationData", "updateSource", live_method::GOAL_UPDATE, "update_source", SourceTransform::Native, "integer"),
    proj("GoalUpdateAutomationData", "goalExtra", live_method::GOAL_UPDATE, "goal_extra", SourceTransform::Native, "string"),
    proj("GoalUpdateAutomationData", "goalId", live_method::GOAL_UPDATE, "goal.id", SourceTransform::Native, "integer"),
    proj("GoalUpdateAutomationData", "goalIdStr", live_method::GOAL_UPDATE, "goal.id_str", SourceTransform::Native, "string"),
    proj("GoalUpdateAutomationData", "goalType", live_method::GOAL_UPDATE, "goal.type", SourceTransform::Native, "integer"),
    proj("GoalUpdateAutomationData", "goalStatus", live_method::GOAL_UPDATE, "goal.status", SourceTransform::Native, "integer"),
    proj("GoalUpdateAutomationData", "goalDescription", live_method::GOAL_UPDATE, "goal.description", SourceTransform::Native, "string"),
    proj("GoalUpdateAutomationData", "indicatorKey", live_method::GOAL_UPDATE, "indicator.key", SourceTransform::Native, "string"),
    proj("GoalUpdateAutomationData", "indicatorOp", live_method::GOAL_UPDATE, "indicator.op", SourceTransform::Native, "integer"),
    proj("GoalUpdateAutomationData", "subGoals", live_method::GOAL_UPDATE, "goal.sub_goals", SourceTransform::NormalizedMessageArray, "array"),
    proj("GoalUpdateAutomationData", "statsTotalCoins", live_method::GOAL_UPDATE, "goal.stats.total_coins", SourceTransform::NormalizedUnsigned, "integer"),
    proj("GoalUpdateAutomationData", "statsTotalContributor", live_method::GOAL_UPDATE, "goal.stats.total_contributor", SourceTransform::NormalizedUnsigned, "integer"),
    // LinkMicAutomationData <- WebcastLinkMicMethod (flat scalars;
    // `linkedUsers` is a repeated user message normalized into DTOs).
    proj("LinkMicAutomationData", "messageType", live_method::LINK_MIC, "message_type", SourceTransform::Native, "integer"),
    proj("LinkMicAutomationData", "anchorLinkmicId", live_method::LINK_MIC, "anchor_linkmic_id", SourceTransform::Native, "integer"),
    proj("LinkMicAutomationData", "anchorLinkmicIdStr", live_method::LINK_MIC, "anchor_linkmic_id_str", SourceTransform::Native, "string"),
    proj("LinkMicAutomationData", "userId", live_method::LINK_MIC, "user_id", SourceTransform::Native, "integer"),
    proj("LinkMicAutomationData", "fanTicket", live_method::LINK_MIC, "fan_ticket", SourceTransform::NormalizedUnsigned, "integer"),
    proj("LinkMicAutomationData", "totalLinkmicFanTicket", live_method::LINK_MIC, "total_linkmic_fan_ticket", SourceTransform::NormalizedUnsigned, "integer"),
    proj("LinkMicAutomationData", "channelId", live_method::LINK_MIC, "channel_id", SourceTransform::Native, "integer"),
    proj("LinkMicAutomationData", "layout", live_method::LINK_MIC, "layout", SourceTransform::Native, "integer"),
    proj("LinkMicAutomationData", "vendor", live_method::LINK_MIC, "vendor", SourceTransform::Native, "integer"),
    proj("LinkMicAutomationData", "dimension", live_method::LINK_MIC, "dimension", SourceTransform::Native, "integer"),
    proj("LinkMicAutomationData", "theme", live_method::LINK_MIC, "theme", SourceTransform::Native, "string"),
    proj("LinkMicAutomationData", "inviteUid", live_method::LINK_MIC, "invite_uid", SourceTransform::Native, "integer"),
    proj("LinkMicAutomationData", "answer", live_method::LINK_MIC, "answer", SourceTransform::Native, "integer"),
    proj("LinkMicAutomationData", "startTime", live_method::LINK_MIC, "start_time", SourceTransform::Native, "integer"),
    proj("LinkMicAutomationData", "startTimeMs", live_method::LINK_MIC, "start_time_ms", SourceTransform::Native, "integer"),
    proj("LinkMicAutomationData", "duration", live_method::LINK_MIC, "duration", SourceTransform::Native, "integer"),
    proj("LinkMicAutomationData", "matchType", live_method::LINK_MIC, "match_type", SourceTransform::Native, "integer"),
    proj("LinkMicAutomationData", "win", live_method::LINK_MIC, "win", SourceTransform::Native, "boolean"),
    proj("LinkMicAutomationData", "showPopup", live_method::LINK_MIC, "show_popup", SourceTransform::Native, "boolean"),
    proj("LinkMicAutomationData", "prompts", live_method::LINK_MIC, "prompts", SourceTransform::Native, "string"),
    proj("LinkMicAutomationData", "toUserId", live_method::LINK_MIC, "to_user_id", SourceTransform::Native, "integer"),
    proj("LinkMicAutomationData", "linkmicLayout", live_method::LINK_MIC, "linkmic_layout", SourceTransform::Native, "integer"),
    proj("LinkMicAutomationData", "fromUserId", live_method::LINK_MIC, "from_user_id", SourceTransform::Native, "integer"),
    proj("LinkMicAutomationData", "tips", live_method::LINK_MIC, "tips", SourceTransform::Native, "string"),
    proj("LinkMicAutomationData", "confluenceType", live_method::LINK_MIC, "confluence_type", SourceTransform::Native, "integer"),
    proj("LinkMicAutomationData", "fromRoomId", live_method::LINK_MIC, "from_room_id", SourceTransform::Native, "integer"),
    proj("LinkMicAutomationData", "inviteType", live_method::LINK_MIC, "invite_type", SourceTransform::Native, "integer"),
    proj("LinkMicAutomationData", "subType", live_method::LINK_MIC, "sub_type", SourceTransform::Native, "integer"),
    proj("LinkMicAutomationData", "rivalAnchorId", live_method::LINK_MIC, "rival_anchor_id", SourceTransform::Native, "integer"),
    proj("LinkMicAutomationData", "rivalLinkmicId", live_method::LINK_MIC, "rival_linkmic_id", SourceTransform::Native, "integer"),
    proj("LinkMicAutomationData", "rivalLinkmicIdStr", live_method::LINK_MIC, "rival_linkmic_id_str", SourceTransform::Native, "string"),
    proj("LinkMicAutomationData", "secInviteUid", live_method::LINK_MIC, "sec_invite_uid", SourceTransform::Native, "integer"),
    proj("LinkMicAutomationData", "scene", live_method::LINK_MIC, "scene", SourceTransform::Native, "integer"),
    proj("LinkMicAutomationData", "secApplyUid", live_method::LINK_MIC, "sec_apply_uid", SourceTransform::Native, "integer"),
    proj("LinkMicAutomationData", "secFromUserId", live_method::LINK_MIC, "sec_from_user_id", SourceTransform::Native, "string"),
    proj("LinkMicAutomationData", "secToUserId", live_method::LINK_MIC, "sec_to_user_id", SourceTransform::Native, "string"),
    proj("LinkMicAutomationData", "replyType", live_method::LINK_MIC, "reply_type", SourceTransform::Native, "integer"),
    proj("LinkMicAutomationData", "replyPrompts", live_method::LINK_MIC, "reply_prompts", SourceTransform::Native, "string"),
    proj("LinkMicAutomationData", "fanTicketIconType", live_method::LINK_MIC, "fan_ticket_icon_type", SourceTransform::Native, "integer"),
    proj("LinkMicAutomationData", "linkedUsers", live_method::LINK_MIC, "linked_users", SourceTransform::NormalizedMessageArray, "array"),
];
