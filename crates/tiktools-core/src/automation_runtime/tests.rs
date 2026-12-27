//! Automation runtime unit tests.
mod provenance;
mod versioned;

use super::http_actions::http_error_reason;
use crate::{AppCore, AutomationEvent, HostEmitter};
use serde_json::{json, Value};
use std::sync::atomic::Ordering;
use std::sync::Arc;

struct NoopEmitter;
impl HostEmitter for NoopEmitter {
    fn emit(&self, _: crate::ipc::messages::HostMessage) {}
}

fn automation_counters(core: &AppCore) -> (u64, u64, u64, u64) {
    let state = &core.automation_state;
    (
        state.events_completed.load(Ordering::Relaxed),
        state.actions_ok.load(Ordering::Relaxed),
        state.actions_failed.load(Ordering::Relaxed),
        state.exec_latency_sum_ms.load(Ordering::Relaxed),
    )
}

/// Live execution records completions and distinguishes action success
/// from failure, so saturation (rejected admissions) never masquerades
/// as plugin failure.
#[tokio::test]
async fn automation_execution_records_outcomes() {
    use crate::services::{AwardOptions, PointAction};
    let core = Arc::new(AppCore::new(Arc::new(NoopEmitter)));
    core.points.award_points(
        "metrics-viewer",
        PointAction::Manual,
        AwardOptions {
            custom_amount: Some(10.0),
            ..AwardOptions::default()
        },
    );
    core.automation.replace_snapshot(&json!({
        "actions": [{
            "id": "act", "name": "Subtract", "enabled": true,
            "typeId": "core.points.subtract",
            "config": {"uniqueId": "{{ event.user.uniqueId }}", "amount": 1.0},
        }],
        "events": [{
            "id": "event", "enabled": true, "trigger": "live.chat",
            "filters": [], "actionIds": ["act"],
        }],
    }));
    let event_for =
        |user: &str| json!({"type": "live.chat", "user": {"uniqueId": user}, "data": {}});
    let (completed, ok, failed, _) = automation_counters(&core);
    core.run_automation_event(AutomationEvent::owner(event_for("metrics-viewer")))
        .await;
    let (completed2, ok2, failed2, _) = automation_counters(&core);
    assert_eq!(completed2, completed + 1);
    assert_eq!(ok2, ok + 1);
    assert_eq!(failed2, failed);
    // Unknown viewer: the action fails deterministically, counted apart.
    core.run_automation_event(AutomationEvent::owner(event_for("metrics-ghost")))
        .await;
    let (completed3, ok3, failed3, _) = automation_counters(&core);
    assert_eq!(completed3, completed + 2);
    assert_eq!(ok3, ok + 1);
    assert_eq!(failed3, failed + 1);
}

#[test]
fn fast_decision_lane_records_outcomes_and_health_latency() {
    let core = AppCore::new(Arc::new(NoopEmitter));
    core.automation.replace_snapshot(&json!({
        "actions": [{
            "id": "decide", "name": "Decide", "enabled": true,
            "typeId": "core.decision",
            "config": {"action": "suppress", "targets": "feed", "reason": "bad-term"},
        }],
        "events": [{
            "id": "decision-rule", "enabled": true, "trigger": "live.chat",
            "filters": [{"path": "event.data.comment", "operator": "contains", "value": "bad"}],
            "actionIds": ["decide"],
        }],
    }));
    let bad = json!({
        "type": "live.chat",
        "user": {"uniqueId": "alice"},
        "data": {"comment": "very bad"},
    });
    let decisions = core.evaluate_fast_lane_decision_rules(&bad);
    assert_eq!(decisions.len(), 1);
    assert_eq!(
        decisions[0].action,
        tiktools_plugin_api::DecisionAction::Suppress
    );
    assert_eq!(
        decisions[0].status,
        tiktools_plugin_api::DecisionStatus::Provisional
    );
    assert_eq!(
        core.automation_state
            .decision_fast_evaluated
            .load(Ordering::Relaxed),
        1
    );
    assert_eq!(
        core.automation_state
            .decision_fast_hidden
            .load(Ordering::Relaxed),
        1
    );

    let clean = json!({
        "type": "live.chat",
        "user": {"uniqueId": "alice"},
        "data": {"comment": "hello"},
    });
    assert!(core.evaluate_fast_lane_decision_rules(&clean).is_empty());
    assert_eq!(
        core.automation_state
            .decision_fast_allowed
            .load(Ordering::Relaxed),
        1
    );
    let lane = &core.system_health()["automation"]["fastDecisionLane"];
    assert_eq!(lane["evaluated"], 2);
    assert_eq!(lane["hidden"], 1);
    assert_eq!(lane["allowed"], 1);
    assert_eq!(lane["latency"]["samples"], 2);
    assert!(lane["latency"]["p50Ms"].is_number());
    assert!(lane["latency"]["p95Ms"].is_number());
    assert!(lane["latency"]["p99Ms"].is_number());
}

#[tokio::test]
async fn automation_plane_decision_suppresses_entire_dispatch() {
    use crate::services::{AwardOptions, PointAction};
    let core = Arc::new(AppCore::new(Arc::new(NoopEmitter)));
    core.points.award_points(
        "decision-viewer",
        PointAction::Manual,
        AwardOptions {
            custom_amount: Some(10.0),
            ..AwardOptions::default()
        },
    );
    core.automation.replace_snapshot(&json!({
        "actions": [{
            "id": "penalty", "name": "Penalty", "enabled": true,
            "typeId": "core.points.subtract",
            "config": {"uniqueId": "{{ event.user.uniqueId }}", "amount": 1.0},
        }],
        "events": [{
            "id": "event", "enabled": true, "trigger": "live.chat",
            "filters": [], "actionIds": ["penalty"],
        }],
    }));
    let mut event = json!({
        "type": "live.chat",
        "user": {"uniqueId": "decision-viewer"},
        "data": {"comment": "hello"},
    });
    let decision = tiktools_plugin_api::EventDecision::suppress(
        tiktools_plugin_api::DecisionActor {
            kind: "core-rules".into(),
            id: "test".into(),
        },
        vec![tiktools_plugin_api::DecisionTarget::Automation],
    );
    crate::decision_engine::write_event_decisions(&mut event, &[decision]);
    core.run_automation_event(AutomationEvent::owner(event))
        .await;
    assert_eq!(
        core.points.viewer("decision-viewer").unwrap()["points"],
        json!(10.0)
    );
}

#[tokio::test]
async fn points_target_decision_skips_only_points_effects() {
    use crate::services::{AwardOptions, PointAction};
    let core = Arc::new(AppCore::new(Arc::new(NoopEmitter)));
    core.points.award_points(
        "target-viewer",
        PointAction::Manual,
        AwardOptions {
            custom_amount: Some(10.0),
            ..AwardOptions::default()
        },
    );
    core.automation.replace_snapshot(&json!({
        "actions": [{
            "id": "penalty", "name": "Penalty", "enabled": true,
            "typeId": "core.points.subtract",
            "config": {"uniqueId": "{{ event.user.uniqueId }}", "amount": 1.0},
        }],
        "events": [{
            "id": "event", "enabled": true, "trigger": "live.chat",
            "filters": [], "actionIds": ["penalty"],
        }],
    }));
    let mut event = json!({
        "type": "live.chat",
        "user": {"uniqueId": "target-viewer"},
        "data": {"comment": "hello"},
    });
    let decision = tiktools_plugin_api::EventDecision::suppress(
        tiktools_plugin_api::DecisionActor {
            kind: "core-rules".into(),
            id: "test".into(),
        },
        vec![tiktools_plugin_api::DecisionTarget::Points],
    );
    crate::decision_engine::write_event_decisions(&mut event, &[decision]);
    core.run_automation_event(AutomationEvent::owner(event))
        .await;
    assert_eq!(
        core.points.viewer("target-viewer").unwrap()["points"],
        json!(10.0)
    );
}

#[test]
fn error_reasons_prefer_server_messages_then_snippets() {
    // SonicBoom-style JSON error envelope.
    assert_eq!(
        http_error_reason(
            &json!({"error": "bad_request", "message": "voice must be a valid voice name"})
        )
        .as_deref(),
        Some("voice must be a valid voice name")
    );
    // Code-only envelope falls back to the code.
    assert_eq!(
        http_error_reason(&json!({"error": "bad_request"})).as_deref(),
        Some("bad_request")
    );
    // Plain-text bodies collapse whitespace and truncate.
    assert_eq!(
        http_error_reason(&Value::String("  failed\nbadly  ".to_owned())).as_deref(),
        Some("failed badly")
    );
    let long = "x".repeat(500);
    let reason = http_error_reason(&Value::String(long)).unwrap();
    assert_eq!(reason.chars().count(), 301);
    assert!(reason.ends_with('…'));
    // Empty or scalar bodies keep the legacy bare status text.
    assert_eq!(http_error_reason(&Value::String("   ".to_owned())), None);
    assert_eq!(http_error_reason(&Value::Null), None);
    assert_eq!(http_error_reason(&json!(500)), None);
}

#[tokio::test]
async fn manual_legacy_chat_replays_only_native_canonical_observations() {
    let core = Arc::new(AppCore::new(Arc::new(NoopEmitter)));
    let legacy = tiktools_contracts::event_catalog::legacy_live_trigger("live.chat").unwrap();
    let draft = json!({
        "id":"native-chat", "name":"Chat", "enabled":false,
        "trigger":legacy, "filters":[], "actionIds":[]
    });
    for (platform, expected) in [
        ("acme.provider", "sample"),
        (crate::live_platforms::TIKTOK_PROVIDER_ID, "live"),
    ] {
        let event = json!({
            "id":"sample", "type":"live.chat", "platform":platform,
            "user":{"uniqueId":"sample"}, "data":{"comment":"seen"}
        });
        core.remember_automation_event(&AutomationEvent::owner(event.clone()));
        let fired = core.fire_synthetic_event(legacy, None, Some(&draft)).await;
        assert_eq!(fired["eventSource"], expected, "{fired}");
        assert_eq!(fired["draftMatched"], true, "{fired}");
        if expected == "sample" {
            let dry = core.test_event(&draft, Some(&event)).await;
            assert_eq!(dry["error"], "invalid_params");
        }
    }
}

#[cfg(feature = "persistence")]
#[tokio::test]
async fn historical_owner_overrides_parse_chat_without_changing_the_saved_rule_view() {
    let fixture = crate::control::approval_test_support::Fixture::new();
    let core = fixture.core();
    let legacy = tiktools_contracts::event_catalog::legacy_live_trigger("live.chat").unwrap();
    let native = crate::live_platforms::TIKTOK_PROVIDER_ID;
    core.automation.replace_snapshot(&json!({"actions":[{
        "id":"log", "enabled":true, "typeId":"core.log",
        "config":{"message":"{{event.type}} {{event.platform}} {{event.data.args}}"}
    }]}));
    let draft = json!({
        "id":"draft","name":"Command","trigger":legacy,"actionIds":["log"],
        "filters":[
            {"path":"event.type","operator":"eq","value":legacy},
            {"path":"event.data.command","operator":"eq","value":"play"}
        ]
    });
    let mut pasted = json!({
        "type":"live.gift","platform":null,
        "data":{"comment":"!Play Orion","command":"stale","args":"forged"}
    });
    let dry = core.test_event(&draft, Some(&pasted)).await;
    assert_eq!(dry["status"], "ok", "{dry}");
    assert_eq!(
        dry["actions"][0]["summary"],
        format!("{legacy} {native} Orion")
    );
    let mut raw = core.events.subscribe_domain();
    let fire = core
        .fire_synthetic_event(legacy, Some(&pasted), Some(&draft))
        .await;
    assert_eq!(fire["draftMatched"], true, "{fire}");
    assert_eq!(fire["eventData"]["command"], "play");
    assert_eq!(fire["eventData"]["args"], "Orion");
    // The domain bus also carries unrelated host notifications.
    let mut stages = Vec::new();
    loop {
        use crate::events::{DomainEvent, DomainTryRecvError};
        let (stage, event_type, event) = match raw.try_recv() {
            Ok(DomainEvent::LiveEvent { event_type, event }) => ("raw", event_type, event),
            Ok(DomainEvent::LiveEnrichedEvent { event_type, event }) => {
                ("enriched", event_type, event)
            }
            Ok(_) => continue,
            Err(DomainTryRecvError::Empty) => break,
            Err(error) => panic!("event subscriber failed: {error:?}"),
        };
        stages.push(stage);
        assert_eq!(event_type, "live.chat");
        assert_eq!(event["platform"], native);
        assert_eq!(event["data"]["command"], "play");
        assert_eq!(event["data"]["args"], "Orion");
    }
    assert_eq!(stages, ["raw", "enriched"]);

    for stamp in [json!("acme.external"), json!(false), json!({"id":native})] {
        pasted["platform"] = stamp;
        let dry = core.test_event(&draft, Some(&pasted)).await;
        assert_eq!(dry["error"], "invalid_params");
        let fire = core
            .fire_synthetic_event(legacy, Some(&pasted), Some(&draft))
            .await;
        assert_eq!(fire["error"], "invalid_params");
    }
}

#[cfg(feature = "persistence")]
#[tokio::test]
async fn migrated_rule_needs_an_explicit_platform_before_publishing_a_sample() {
    let fixture = crate::control::approval_test_support::Fixture::new();
    let core = fixture.core();
    let legacy = tiktools_contracts::event_catalog::legacy_live_trigger("live.chat").unwrap();
    let native = crate::live_platforms::TIKTOK_PROVIDER_ID;
    core.automation.replace_snapshot(&json!({
        "actions":[{"id":"log","typeId":"core.log","enabled":true,"config":{"message":"seen"}}],
        "events":[{
            "id":"unstamped","trigger":"live.chat","enabled":true,"actionIds":["log"],
            "filters":[{"path":"event.platform","operator":"is-false"}]
        }]
    }));
    let unstamped = json!({"type":"live.chat","data":{"comment":"hello"}});
    assert_eq!(core.automation.matching_events(&unstamped).len(), 1);
    for mode in ["and", "or"] {
        let original = json!({
            "id":"draft","name":"Saved chat","trigger":legacy,"actionIds":["log"],"matchMode":mode,
            "filters":[{"path":"event.data.comment","operator":"eq","value":"hello"}]
        });
        let draft =
            crate::control::owner_library::live_import::convert(&original, "live.chat").unwrap();
        let mut events = core.events.subscribe_domain();
        let previous_runs = core.automation_runs().len();
        for input in [None, Some(&unstamped)] {
            let dry = core.test_event(&draft, input).await;
            let fire = core
                .fire_synthetic_event("live.chat", input, Some(&draft))
                .await;
            for result in [&dry, &fire] {
                assert_eq!(result["status"], "error", "{result}");
                assert!(result["summary"].as_str().unwrap().contains("platform"));
            }
            assert_eq!(fire["matched"], 0);
            assert!(events.try_recv().is_err());
            assert_eq!(core.automation_runs().len(), previous_runs);
        }
        let explicit = json!({"platform":native, "data":{"comment":"hello"}});
        let dry = core.test_event(&draft, Some(&explicit)).await;
        assert_eq!(dry["status"], "ok", "{dry}");
        let fire = core
            .fire_synthetic_event("live.chat", Some(&explicit), Some(&draft))
            .await;
        assert_eq!(fire["status"], "ok", "{fire}");
        assert_eq!(fire["matched"], 1);
        assert_eq!(fire["draftMatched"], true);
    }
}

#[cfg(feature = "persistence")]
#[tokio::test]
async fn generic_sample_filters_cannot_activate_native_subscriptions() {
    let fixture = crate::control::approval_test_support::Fixture::new();
    let core = fixture.core();
    let legacy = tiktools_contracts::event_catalog::legacy_live_trigger("live.chat").unwrap();
    let native = crate::live_platforms::TIKTOK_PROVIDER_ID;
    core.automation.replace_snapshot(&json!({"events":[{
        "id":"native","trigger":legacy,"enabled":true,"filters":[],"actionIds":[]
    }]}));
    for (path, value) in [
        ("event.type", legacy),
        ("{{ event.platform }}", native),
        ("platform", native),
    ] {
        let draft = json!({
            "id":"draft","name":"Draft","trigger":"live.chat","actionIds":[],
            "anyOf":[[{"path":path,"operator":"eq","value":value}]]
        });
        let fired = core
            .fire_synthetic_event("live.chat", None, Some(&draft))
            .await;
        assert_eq!(fired["pinned"], json!([]), "{fired}");
        assert_eq!(fired["matched"], 0, "{fired}");
    }
}

#[tokio::test]
async fn standalone_action_tests_use_the_same_native_topic_for_sample_and_replay() {
    let core = Arc::new(AppCore::new(Arc::new(NoopEmitter)));
    let legacy = tiktools_contracts::event_catalog::legacy_live_trigger("live.chat").unwrap();
    let native = crate::live_platforms::TIKTOK_PROVIDER_ID;
    let action = json!({
        "id":"log-topic","name":"Topic","typeId":"core.log",
        "config":{"message":"{{event.type}} {{event.platform}}"}
    });
    for source in ["sample", "live"] {
        let result = core.test_action(&action, Some(legacy)).await;
        assert_eq!(result["eventSource"], source, "{result}");
        assert_eq!(result["summary"], format!("live.chat {native}"), "{result}");
        core.remember_automation_event(&AutomationEvent::owner(json!({
            "type":"live.chat", "platform":native, "data":{"comment":"hello"}
        })));
    }
}

#[tokio::test]
async fn live_context_and_replay_share_one_provider_checked_observation_per_topic() {
    let core = Arc::new(AppCore::new(Arc::new(NoopEmitter)));
    let native = crate::live_platforms::TIKTOK_PROVIDER_ID;
    for descriptor in tiktools_contracts::event_catalog::EVENTS {
        let Some(legacy) = descriptor.legacy_id else {
            continue;
        };
        let canonical = descriptor.id;
        let remember = |topic: &str, platform: Value, id: &str| {
            core.remember_automation_event(&AutomationEvent::owner(json!({
                "id": id, "type": topic, "platform": platform, "data": {}
            })));
        };

        // A retained historical event and its successor must share a slot.
        remember(legacy, Value::Null, "old");
        let historical = core.last_event_for(canonical).unwrap();
        assert_eq!(historical["type"], canonical);
        assert_eq!(historical["platform"], native);
        assert_eq!(historical["id"], "old");
        assert_eq!(
            core.automation_context_for(canonical),
            core.automation_context()
        );
        remember(canonical, json!(native), "current");
        let current = core.automation_context();
        assert_eq!(current.0.as_ref().unwrap()["id"], "current");
        assert!(current.1.is_some());
        assert_eq!(core.automation_context_for(legacy), current);
        assert_eq!(core.automation_context_for(canonical), current);
        assert_eq!(core.last_event_for(legacy), current.0);

        // A conflicting historical stamp cannot poison or replace the slot.
        remember(legacy, json!("acme.provider"), "conflicting");
        assert_eq!(core.automation_context_for(legacy), current);
        assert_eq!(core.automation_context(), current);
        for platform in [json!("acme.provider"), Value::Null] {
            remember(canonical, platform, "other");
            assert_eq!(core.automation_context_for(legacy), (None, None));
            assert_eq!(core.last_event_for(legacy), None);
            assert_eq!(
                core.automation_context_for(canonical),
                core.automation_context()
            );
            assert_eq!(core.last_event_for(canonical).unwrap()["id"], "other");
        }
    }
}
