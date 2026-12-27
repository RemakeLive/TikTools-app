//! Canonical automation event IDs and their public data contracts.
//!
//! Each row also describes the IDs available to V1 consumers. A legacy ID
//! identifies its existing published event, with that event's own data shape.
//! Sharing a catalog row does not authorize event ingress or alias dispatch.

use serde::Serialize;

#[path = "event_catalog/migrations/v1/live.rs"]
mod v1;

pub const VERSION: u32 = 1;

/// User and intelligence fields exposed by the event's automation contract.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum EventScope {
    Chat,
    User,
    Processing,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct EventDescriptor {
    /// Provider-neutral automation event ID.
    pub id: &'static str,
    /// Name of the payload definition in the automation JSON Schema.
    pub data_interface: &'static str,
    pub scope: EventScope,
    /// Historical import metadata, excluded from public discovery.
    #[serde(skip)]
    pub legacy_id: Option<&'static str>,
    /// V1 payload definition when it differs from the canonical definition.
    #[serde(skip)]
    pub legacy_data_interface: Option<&'static str>,
    /// Whether V1 hosts already publish and accept the canonical ID.
    pub v1: bool,
}

macro_rules! live {
    ($id:literal, $data:ident, $scope:ident, $legacy:path) => {
        EventDescriptor {
            id: $id,
            data_interface: stringify!($data),
            scope: EventScope::$scope,
            legacy_id: Some($legacy),
            legacy_data_interface: None,
            v1: true,
        }
    };
}

const fn host(id: &'static str, data_interface: &'static str) -> EventDescriptor {
    EventDescriptor {
        id,
        data_interface,
        scope: EventScope::Processing,
        legacy_id: None,
        legacy_data_interface: None,
        v1: true,
    }
}

pub const EVENTS: &[EventDescriptor] = &[
    live!("live.chat", ChatAutomationData, Chat, v1::CHAT),
    live!(
        "live.emote_chat",
        EmoteChatAutomationData,
        User,
        v1::EMOTE_CHAT
    ),
    EventDescriptor {
        legacy_data_interface: Some(stringify!(GiftAutomationData)),
        ..live!("live.gift", LiveGiftAutomationData, User, v1::GIFT)
    },
    live!("live.like", LikeAutomationData, User, v1::LIKE),
    live!("live.follow", SocialAutomationData, User, v1::FOLLOW),
    live!("live.share", SocialAutomationData, User, v1::SHARE),
    live!("live.repost", SocialAutomationData, User, v1::REPOST),
    live!("live.join", MemberAutomationData, User, v1::JOIN),
    live!("live.social", SocialAutomationData, User, v1::SOCIAL),
    live!(
        "live.room_stats",
        RoomStatsAutomationData,
        Processing,
        v1::ROOM_STATS
    ),
    live!(
        "live.connected",
        ConnectionAutomationData,
        Processing,
        v1::CONNECTED
    ),
    live!(
        "live.disconnected",
        ConnectionAutomationData,
        Processing,
        v1::DISCONNECTED
    ),
    EventDescriptor {
        id: "live.subscription",
        data_interface: stringify!(SubscriptionAutomationData),
        scope: EventScope::User,
        legacy_id: Some(v1::SUBSCRIBE),
        legacy_data_interface: Some(stringify!(SubscribeAutomationData)),
        v1: true,
    },
    live!(
        "live.envelope",
        EnvelopeAutomationData,
        Processing,
        v1::ENVELOPE
    ),
    live!(
        "live.control",
        ControlAutomationData,
        Processing,
        v1::CONTROL
    ),
    live!("live.question", QuestionAutomationData, User, v1::QUESTION),
    live!("live.room_pin", RoomPinAutomationData, User, v1::ROOM_PIN),
    live!(
        "live.room_notice",
        RoomAutomationData,
        Processing,
        v1::ROOM_NOTICE
    ),
    live!("live.banner", BannerAutomationData, Processing, v1::BANNER),
    live!(
        "live.goal_update",
        GoalUpdateAutomationData,
        Processing,
        v1::GOAL_UPDATE
    ),
    live!(
        "live.link_mic",
        LinkMicAutomationData,
        Processing,
        v1::LINK_MIC
    ),
    host("points.awarded", stringify!(PointsAwardedAutomationData)),
    host("plugin.emit", stringify!(PluginEmitAutomationData)),
    host("competition.started", stringify!(CompetitionAutomationData)),
    host("competition.paused", stringify!(CompetitionAutomationData)),
    host("competition.resumed", stringify!(CompetitionAutomationData)),
    host(
        "competition.cancelled",
        stringify!(CompetitionAutomationData),
    ),
    host(
        "competition.finished",
        stringify!(CompetitionAutomationData),
    ),
    host(
        "competition.winner.selected",
        stringify!(CompetitionAutomationData),
    ),
    host(
        "competition.action.completed",
        stringify!(CompetitionAutomationData),
    ),
    host(
        "competition.action.failed",
        stringify!(CompetitionAutomationData),
    ),
];

/// Exact app topic mapping for saved records. Generic provider ingress
/// validates its own typed SDK payloads before publication.
pub fn canonical_live_trigger(legacy: &str) -> Option<&'static str> {
    EVENTS
        .iter()
        .find(|entry| entry.v1 && entry.legacy_id == Some(legacy))
        .map(|entry| entry.id)
}

/// Select the canonical payload shape for a saved input. This is not a
/// trigger match: source restrictions still apply when dispatching a rule.
pub fn payload_topic(input: &str) -> &str {
    if input.starts_with("tiktok.") {
        return canonical_live_trigger(input).unwrap_or(input);
    }
    input
}

pub fn legacy_live_trigger(canonical: &str) -> Option<&'static str> {
    EVENTS
        .iter()
        .find(|entry| entry.v1 && entry.id == canonical)
        .and_then(|entry| entry.legacy_id)
}

/// Whether typed LIVE ingress can publish this canonical observation.
pub fn is_canonical_live_trigger(trigger: &str) -> bool {
    EVENTS
        .iter()
        .any(|entry| entry.v1 && entry.legacy_id.is_some() && entry.id == trigger)
}

/// V1 names remain reserved for storage and import. They never grant a
/// subscription, a live match or permission to publish a new observation.
pub fn is_retired_live_trigger(trigger: &str) -> bool {
    trigger.starts_with("tiktok.") && EVENTS.iter().any(|entry| entry.legacy_id == Some(trigger))
}

/// Only canonical topics can appear on the published LIVE stream.
pub use is_canonical_live_trigger as is_published_live_trigger;

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{automation_contract_schema, SubscriptionAutomationData};
    use serde_json::json;
    use std::collections::BTreeSet;

    #[test]
    fn ids_cover_the_canonical_catalog_and_are_disjoint_from_legacy_ids() {
        let canonical: BTreeSet<_> = EVENTS.iter().map(|entry| entry.id).collect();
        let legacy: BTreeSet<_> = EVENTS.iter().filter_map(|entry| entry.legacy_id).collect();
        assert_eq!(EVENTS.len(), 31);
        assert_eq!(canonical.len(), EVENTS.len());
        assert_eq!(legacy.len(), 21);
        assert_eq!(
            legacy.len(),
            EVENTS.iter().filter(|e| e.legacy_id.is_some()).count()
        );
        assert!(canonical.is_disjoint(&legacy));
        assert!(canonical.iter().all(|id| !id.starts_with("tiktok.")));

        for entry in EVENTS {
            if let Some(legacy_id) = entry.legacy_id {
                let suffix = entry.id.strip_prefix("live.").unwrap();
                let legacy_suffix = if suffix == "subscription" {
                    "subscribe"
                } else {
                    suffix
                };
                assert_eq!(legacy_id.strip_prefix("tiktok."), Some(legacy_suffix));
            } else {
                assert!(!entry.id.starts_with("live.") && entry.v1);
                assert!(entry.legacy_data_interface.is_none());
            }
        }
    }

    #[test]
    fn every_live_topic_is_active_and_retains_its_legacy_lookup() {
        assert!(EVENTS.iter().all(|entry| entry.v1));
        for entry in EVENTS.iter().filter(|entry| entry.legacy_id.is_some()) {
            let legacy = entry.legacy_id.unwrap();
            assert_eq!(canonical_live_trigger(legacy), Some(entry.id));
            assert_eq!(legacy_live_trigger(entry.id), Some(legacy));
            assert_eq!(payload_topic(legacy), entry.id);
            assert_eq!(payload_topic(entry.id), entry.id);
            assert!(is_published_live_trigger(entry.id));
            assert!(!is_published_live_trigger(legacy));
            assert!(is_retired_live_trigger(legacy));
            assert!(!is_retired_live_trigger(entry.id));
        }
        assert_eq!(payload_topic("tiktok.unknown"), "tiktok.unknown");
        assert_eq!(payload_topic("plugin.emit"), "plugin.emit");
        assert!(!is_published_live_trigger("live.unknown"));
        assert!(!is_published_live_trigger("points.awarded"));
    }

    #[test]
    fn schema_exports_catalog_and_referenced_payload_definitions() {
        let schema = automation_contract_schema();
        assert_eq!(schema["x-event-catalog"]["version"], VERSION);
        assert_eq!(
            schema["x-event-catalog"]["events"],
            serde_json::to_value(EVENTS).unwrap()
        );
        assert_eq!(schema["x-event-catalog"]["events"][0]["scope"], "chat");
        for row in schema["x-event-catalog"]["events"].as_array().unwrap() {
            assert!(row.get("legacyId").is_none());
            assert!(row.get("legacyDataInterface").is_none());
        }
        let definitions = schema["$defs"].as_object().unwrap();
        for entry in EVENTS {
            assert!(
                definitions.contains_key(entry.data_interface),
                "{}: {} has no schema definition",
                entry.id,
                entry.data_interface,
            );
            if let Some(legacy) = entry.legacy_data_interface {
                assert!(
                    definitions.contains_key(legacy),
                    "{}: {legacy} has no schema definition",
                    entry.id
                );
            }
        }
    }

    #[test]
    fn generic_subscription_matches_live_ingress_without_changing_the_legacy_contract() {
        let payload = json!({
            "action": 3,
            "memberCount": 0,
            "tier": null,
            "months": 2,
            "gifted": true,
            "method": "live.subscription",
            "msgId": "demo-source",
            "isHistory": false,
        });
        let subscription: SubscriptionAutomationData =
            serde_json::from_value(payload.clone()).unwrap();
        assert_eq!(serde_json::to_value(subscription).unwrap(), payload);
        let schema = automation_contract_schema();
        let generic = &schema["$defs"]["SubscriptionAutomationData"];
        assert!(generic.get("x-native-method").is_none());
        assert_eq!(generic["properties"]["gifted"]["type"], "boolean");
        let legacy = &schema["$defs"]["SubscribeAutomationData"];
        assert_eq!(legacy["x-native-method"], "WebcastSubNotifyMessage");
        assert!(legacy["properties"].get("gifted").is_none());
        let entry = EVENTS
            .iter()
            .find(|entry| entry.id == "live.subscription")
            .unwrap();
        assert_eq!(entry.legacy_id, Some(v1::SUBSCRIBE));
        assert_eq!(entry.legacy_data_interface, Some("SubscribeAutomationData"));
    }
}
