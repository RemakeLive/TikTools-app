//! Automation service unit tests.

use super::*;
use serde_json::json;

#[test]
fn enriched_intel_paths_match_generic_filters() {
    let service = AutomationService::default();
    let record = json!({
        "id": "event",
        "enabled": true,
        "trigger": "live.chat",
        "filters": [
            {"path": "event.intel.comment.composition.emojiOnly", "operator": "is-true"},
            {"path": "event.intel.comment.spam.score", "operator": "lt", "value": "0.70"},
            {"path": "event.intel.comment.language.top", "operator": "eq", "value": "es"},
        ],
    });
    let matching = json!({
        "type": "live.chat",
        "user": {"uniqueId": "alice"},
        "data": {"comment": "😂😂😂"},
        "intel": {"comment": {
            "composition": {"emojiOnly": true},
            "spam": {"score": 0.04},
            "language": {"top": "es", "confidence": 0.9},
        }},
    });
    assert!(service.event_record_matches(&record, &matching));
    // Raw events without enrichment never match intel filters.
    let raw = json!({
        "type": "live.chat",
        "user": {"uniqueId": "alice"},
        "data": {"comment": "😂😂😂"},
    });
    assert!(!service.event_record_matches(&record, &raw));
    // Score above the threshold fails the numeric filter.
    let spammy = json!({
        "type": "live.chat",
        "user": {"uniqueId": "alice"},
        "data": {"comment": "buy now"},
        "intel": {"comment": {
            "composition": {"emojiOnly": true},
            "spam": {"score": 0.91},
            "language": {"top": "es", "confidence": 0.9},
        }},
    });
    assert!(!service.event_record_matches(&record, &spammy));
}

#[test]
fn not_starts_with_excludes_prefixed_messages_and_lists_mean_none_of() {
    let service = AutomationService::default();
    let record = json!({
        "id": "event",
        "enabled": true,
        "trigger": "live.chat",
        "filters": [{
            "path": "event.data.comment",
            "operator": "not-starts-with",
            "values": ["!f1 ", "!m1 "],
        }],
    });
    let event = |comment: &str| {
        json!({
            "type": "live.chat",
            "user": {"uniqueId": "alice"},
            "data": {"comment": comment},
        })
    };
    assert!(service.event_record_matches(&record, &event("hola a todos")));
    assert!(!service.event_record_matches(&record, &event("!f1 hola")));
    assert!(!service.event_record_matches(&record, &event("!M1 hola")));
    assert!(service.event_record_matches(&record, &event("!f2 hola")));
    assert!(service.event_record_matches(&record, &event("!f10 hola")));

    let single = json!({
        "id": "event",
        "enabled": true,
        "trigger": "live.chat",
        "filters": [{"path": "event.data.comment", "operator": "not-starts-with", "value": "!"}],
    });
    assert!(!service.event_record_matches(&single, &event("!cualquier cosa")));
    assert!(service.event_record_matches(&single, &event("texto normal")));
}

#[test]
fn matches_filters_and_enforces_user_cooldowns() {
    let service = AutomationService::default();
    service.replace_snapshot(&json!({
        "actions": [{"id":"action","enabled":true}],
        "events": [{
            "id":"event","enabled":true,"trigger":"live.chat",
            "filters":[{"path":"event.data.comment","operator":"contains","value":"hello"}],
            "cooldownMs":1000,"cooldownScope":"user","actionIds":["action"]
        }]
    }));
    let event =
        json!({"type":"live.chat","user":{"uniqueId":"alice"},"data":{"comment":"Hello there"}});
    let record = service
        .matching_events(&event)
        .pop()
        .expect("event should match");
    assert!(service.claim_event(&record, &event, 100));
    assert!(!service.claim_event(&record, &event, 500));
    assert!(service.claim_event(&record, &event, 1_100));
    assert_eq!(service.actions_for_event(&record).len(), 1);
}

#[cfg(feature = "persistence")]
#[test]
fn gift_name_filter_and_user_cooldown_respect_projected_live_events() {
    let service = AutomationService::default();
    let record = json!({"id":"gift-event","enabled":true,"trigger":crate::tests::v1::GIFT,
        "filters":[{"path":"event.data.giftName","operator":"contains","value":"rose"}],
        "cooldownMs":1000,"cooldownScope":"user","actionIds":[]});
    let event = |viewer: &str, name: Option<&str>| {
        let mut data = serde_json::Map::new();
        if let Some(name) = name {
            data.insert("giftName".into(), json!(name));
        }
        crate::services::automation_approval_policy::project_event(&json!({
            "type":crate::tests::v1::GIFT,"user":{"uniqueId":viewer},"data":data,
        }))
    };
    let alice = event("alice", Some("ROSE bouquet"));
    let bob = event("bob", Some("Rose"));
    assert!(service.event_record_matches(&record, &alice));
    assert!(!service.event_record_matches(&record, &event("alice", Some("Heart"))));
    assert!(!service.event_record_matches(&record, &event("alice", None)));
    assert!(service.claim_projected_event(&record, &alice, 100, || true));
    assert!(!service.claim_projected_event(&record, &alice, 500, || true));
    assert!(service.claim_projected_event(&record, &bob, 500, || true));
    assert!(service.claim_projected_event(&record, &alice, 1100, || true));
}
#[test]
fn native_dispatch_index_tracks_historical_rule_edits_and_removals() {
    let service = AutomationService::default();
    let record = |trigger: &str| json!({"id":"event","enabled":true,"trigger":trigger,"filters":[],"actionIds":[]});
    let native = crate::live_platforms::TIKTOK_PROVIDER_ID;
    let chat = json!({"type":"live.chat","platform":native,"user":{"uniqueId":"alice"}});
    let gift = json!({"type":"live.gift","platform":native,"user":{"uniqueId":"alice"}});

    service.upsert_event(record(crate::tests::v1::CHAT));
    assert_eq!(service.matching_events(&chat).len(), 1);
    assert!(service.matching_events(&gift).is_empty());

    let mut changed = record(crate::tests::v1::GIFT);
    changed["persistedRevision"] = json!("2");
    service.upsert_event(changed);
    assert!(service.matching_events(&chat).is_empty());
    assert_eq!(service.matching_events(&gift).len(), 1);
    {
        let index = recover_rwlock_read(&service.index, "automation index");
        assert!(!index.events_by_trigger.contains_key("live.chat"));
        assert_eq!(index.events_by_trigger["live.gift"].native, ["event"]);
    }

    service.remove_event("event");
    assert!(service.matching_events(&gift).is_empty());
    let index = recover_rwlock_read(&service.index, "automation index");
    assert!(index.events_by_trigger.is_empty());
}

#[test]
fn live_matching_uses_catalog_destinations_and_retains_native_scope() {
    let service = AutomationService::default();
    for entry in tiktools_contracts::event_catalog::EVENTS {
        let Some(legacy) = entry.legacy_id else {
            continue;
        };
        for trigger in [entry.id, legacy] {
            service.upsert_event(json!({
                "id":trigger, "enabled":true, "trigger":trigger, "filters":[], "actionIds":[]
            }));
        }
        let matches = |topic: &str, platform: Option<&str>| {
            service
                .matching_events(&json!({"type":topic,"platform":platform,"data":{}}))
                .into_iter()
                .map(|r| r["id"].clone())
                .collect::<Vec<_>>()
        };
        // The same ID must never occur in two buckets, even after an upsert.
        {
            let index = recover_rwlock_read(&service.index, "automation index");
            assert!(!index.events_by_trigger.contains_key(legacy));
            let bucket = &index.events_by_trigger[entry.id];
            assert_eq!(bucket.direct, [entry.id]);
            assert_eq!(bucket.native, [legacy]);
        }
        for stamp in [
            Value::Null,
            json!(crate::live_platforms::TIKTOK_PROVIDER_ID),
            json!("acme.twitch"),
            json!(false),
        ] {
            for incoming in [legacy, entry.id] {
                let selected =
                    service.matching_events(&json!({"type":incoming,"platform":stamp,"data":{}}));
                for saved in [legacy, entry.id] {
                    assert_eq!(
                        AutomationService::trigger_matches_input(saved, incoming, Some(&stamp)),
                        selected.iter().any(|rule| rule["id"] == saved),
                        "draft mismatch for {saved}, {incoming}, {stamp}"
                    );
                }
            }
        }
        assert_eq!(matches(legacy, None), [legacy, entry.id]);
        assert!(matches(legacy, Some("acme.twitch")).is_empty());
        assert_eq!(matches(entry.id, None), [entry.id]);
        assert_eq!(matches(entry.id, Some("acme.twitch")), [entry.id]);
        assert_eq!(
            matches(entry.id, Some(crate::live_platforms::TIKTOK_PROVIDER_ID)),
            [entry.id, legacy]
        );
    }
}

#[test]
fn subscription_input_binding_tracks_replacement_without_changing_the_observation() {
    let service = AutomationService::default();
    let canonical = "live.subscription";
    let old = tiktools_contracts::event_catalog::legacy_live_trigger(canonical).unwrap();
    let rule = |trigger: &str| {
        json!({
            "id":"subscriber", "enabled":true, "trigger":trigger, "actionIds":[],
            "filters":[{"path":"event.type","operator":"eq","value":trigger}]
        })
    };
    let native = json!({
        "id":"observation","type":canonical,"platform":crate::live_platforms::TIKTOK_PROVIDER_ID,
        "data":{"months":2}
    });
    let external = json!({"type":canonical,"platform":"acme.twitch"});
    service.replace_snapshot(&json!({"events":[rule(old)]}));
    let first = service.matching_records(&native);
    assert_eq!(first.len(), 1);
    assert_eq!(first[0].render_input(&native)["type"], old);
    assert_eq!(first[0].render_input(&external)["type"], canonical);
    assert!(service.matching_records(&external).is_empty());
    assert_eq!(native["type"], canonical);

    service.upsert_event(rule(canonical));
    assert!(!service.is_match_live(&first[0]));
    let updated = service.matching_records(&native);
    assert_eq!(updated.len(), 1);
    assert!(matches!(
        updated[0].render_input(&native),
        std::borrow::Cow::Borrowed(_)
    ));
    assert_eq!(service.matching_records(&external).len(), 1);
}

#[test]
fn migrated_live_filters_preserve_the_original_provider_and_or_conditions() {
    let service = AutomationService::default();
    service.upsert_event(json!({
        "id":"scoped","enabled":true,"trigger":"live.chat","matchMode":"or",
        "filters":[{"path":"data.comment","operator":"eq","value":"yes"},
                   {"path":"data.comment","operator":"eq","value":"ok"}],
        "anyOf":[[{"path":"event.platform","operator":"eq","value":crate::live_platforms::TIKTOK_PROVIDER_ID},
                  {"path":"event.type","operator":"eq","value":"live.chat"}]],
        "actionIds":[]
    }));
    let matching = |kind: &str, provider: &str, text: &str| {
        service
            .matching_events(&json!({"type":kind,"platform":provider,"data":{"comment":text}}))
            .len()
    };
    let native = crate::live_platforms::TIKTOK_PROVIDER_ID;
    assert_eq!(matching(crate::tests::v1::CHAT, native, "yes"), 1);
    assert_eq!(matching(crate::tests::v1::CHAT, "acme.twitch", "yes"), 0);
    let historical =
        json!({"type":crate::tests::v1::CHAT,"platform":native,"data":{"comment":"yes"}});
    let matched = service.matching_records(&historical).pop().unwrap();
    assert_eq!(
        matched.render_input(&historical)["type"],
        crate::tests::v1::CHAT
    );
    assert_eq!(matching("live.chat", native, "ok"), 1);
    assert_eq!(matching("live.chat", native, "no"), 0);
    assert_eq!(matching("live.chat", "acme.twitch", "yes"), 0);
    assert_eq!(matching("live.chat", "", "yes"), 0);
}

#[test]
fn canonical_live_trigger_aliases_never_cross_providers() {
    let service = AutomationService::default();
    service.upsert_event(json!({
        "id":"generic-chat","enabled":true,"trigger":"live.chat","filters":[],"actionIds":[]
    }));
    service.upsert_event(json!({
        "id":"native-chat","enabled":true,"trigger":crate::tests::v1::CHAT,"filters":[],"actionIds":[]
    }));

    let tiktok = json!({"type":crate::tests::v1::CHAT,"user":{"uniqueId":"alice"},"data":{"comment":"hello"}});
    let generic = json!({"type":"live.chat","platform":"acme.twitch","user":{"uniqueId":"alice"},"data":{"comment":"hello"}});
    let tiktok_matches: Vec<_> = service
        .matching_events(&tiktok)
        .into_iter()
        .map(|record| {
            record
                .get("id")
                .and_then(Value::as_str)
                .unwrap_or_default()
                .to_owned()
        })
        .collect();
    assert_eq!(tiktok_matches, ["native-chat", "generic-chat"]);

    let generic_matches: Vec<_> = service
        .matching_events(&generic)
        .into_iter()
        .map(|record| {
            record
                .get("id")
                .and_then(Value::as_str)
                .unwrap_or_default()
                .to_owned()
        })
        .collect();
    assert_eq!(generic_matches, ["generic-chat"]);

    // Rebuilding after an edit must replace the derived entry, not append
    // another copy or leave the old native binding behind.
    for _ in 0..2 {
        service.upsert_event(json!({
            "id":"generic-chat","enabled":true,"trigger":"live.follow","filters":[],"actionIds":[]
        }));
        assert_eq!(service.matching_events(&tiktok).len(), 1);
        assert!(service.matching_events(&generic).is_empty());
        let follow = json!({"type":crate::tests::v1::FOLLOW,"data":{}});
        assert_eq!(service.matching_events(&follow).len(), 1);
    }
}

#[test]
fn plugin_lifecycle_only_controls_extension_triggers() {
    let service = AutomationService::default();
    let host = "competition.started";
    let extension = "hotkey.pressed";
    let triggers = [host, extension];
    let mut snapshot = json!({
        "actions": [{"id":"action","enabled":true}],
        "events": triggers.map(|id| json!({
            "id":id,"enabled":true,"trigger":id,"filters":[],"actionIds":["action"]
        })),
        "eventTypes": triggers.map(|id| json!({
            "type":id,"source":{"kind":"plugin","pluginId":"hotkeys"}
        })),
    });
    for (installed, enabled) in [(true, true), (true, false), (false, false), (true, true)] {
        snapshot["plugins"] = json!([{
            "id":"hotkeys","installed":installed,"enabled":enabled,"available":true
        }]);
        service.replace_snapshot(&snapshot);
        let matches = |id: &str| service.matching_events(&json!({"type":id,"data":{}})).len();
        assert_eq!(matches(host), 1);
        assert_eq!(matches(extension), usize::from(installed && enabled));
    }
}

#[test]
fn plugin_triggers_match_only_while_their_plugin_is_active() {
    let service = AutomationService::default();
    service.replace_snapshot(&json!({
        "actions": [{"id":"action","enabled":true}],
        "events": [{
            "id":"event","enabled":true,"trigger":"hotkey.pressed",
            "filters":[{"path":"event.data.key","operator":"eq","value":"ctrl+k"}],
            "cooldownMs":0,"cooldownScope":"user","actionIds":["action"]
        }],
        "eventTypes": [{
            "type":"hotkey.pressed","title":{"default":"Hotkey pressed"},
            "source":{"kind":"plugin","pluginId":"hotkeys"}
        }],
        "plugins": [{
            "descriptor":{"id":"hotkeys"},"installed":true,"enabled":true,"available":true
        }]
    }));
    let event =
        json!({"type":"hotkey.pressed","user":{"uniqueId":"alice"},"data":{"key":"ctrl+k"}});
    assert_eq!(service.matching_events(&event).len(), 1);

    // Disabled plugin pauses its triggers; built-ins keep matching.
    service.replace_snapshot(&json!({
        "actions": [{"id":"action","enabled":true}],
        "events": [
            {"id":"event","enabled":true,"trigger":"hotkey.pressed","filters":[],"actionIds":["action"]},
            {"id":"builtin","enabled":true,"trigger":"live.chat","filters":[],"actionIds":["action"]}
        ],
        "eventTypes": [{
            "type":"hotkey.pressed","title":{"default":"Hotkey pressed"},
            "source":{"kind":"plugin","pluginId":"hotkeys"}
        }],
        "plugins": [{
            "descriptor":{"id":"hotkeys"},"installed":true,"enabled":false,"available":true
        }]
    }));
    assert!(service.matching_events(&event).is_empty());
    let chat = json!({"type":"live.chat","user":{"uniqueId":"alice"},"data":{}});
    assert_eq!(service.matching_events(&chat).len(), 1);
}

#[test]
fn poll_responses_keep_only_declared_typed_events() {
    let declared = vec!["hotkey.pressed".to_owned()];
    let response = tiktools_plugin_sdk::decode_plugin_result(json!({"events": [
        {"type": "hotkey.pressed", "data": {"key": "ctrl+k"}},
        {"type": crate::tests::v1::CHAT, "data": {}},
        {"type": "live.chat", "data": {}},
        {"type": "hotkey.pressed", "data": "nope"},
        {"type": "other.thing", "data": {}},
    ]}))
    .unwrap();
    let parsed = crate::parse_polled_events(&declared, &response);
    assert_eq!(parsed.events.len(), 1);
    assert_eq!(parsed.events[0].0, "hotkey.pressed");
    assert_eq!(parsed.events[0].1, json!({"key": "ctrl+k"}));
    assert_eq!(parsed.undeclared, 3);
    assert_eq!(parsed.invalid, 1);
    assert_eq!(parsed.truncated, 0);

    // Oversized payloads are dropped.
    let big = "x".repeat(70 * 1024);
    let response = tiktools_plugin_sdk::decode_plugin_result(
        json!({"events": [{"type": "hotkey.pressed", "data": {"blob": big}}]}),
    )
    .unwrap();
    let parsed = crate::parse_polled_events(&declared, &response);
    assert!(parsed.events.is_empty());
    assert_eq!(parsed.invalid, 1);
}

#[test]
fn cooldown_tracking_stays_bounded_without_changing_decisions() {
    let service = AutomationService::default();
    let record = json!({
        "id": "event", "enabled": true, "trigger": "live.chat",
        "filters": [], "cooldownMs": 1_000, "cooldownScope": "user",
        "actionIds": [],
    });
    // One claim per distinct viewer: attacker-controlled cardinality.
    for id in 0..9_000 {
        let event = json!({"type": "live.chat", "user": {"uniqueId": format!("viewer-{id}")}});
        assert!(service.claim_event(&record, &event, 1_000));
    }
    let retained = service
        .cooldowns
        .lock()
        .map(|map| map.len())
        .unwrap_or(usize::MAX);
    assert!(
        retained <= 8_192,
        "cooldown map must stay bounded, got {retained}"
    );
    // Recent keys still decide correctly after the amortized sweeps.
    let recent = json!({"type": "live.chat", "user": {"uniqueId": "viewer-8999"}});
    assert!(!service.claim_event(&record, &recent, 1_500));
    assert!(service.claim_event(&record, &recent, 2_001));
}

#[test]
fn stale_records_are_not_live_after_disable_or_remove() {
    let service = AutomationService::default();
    let snapshot = |enabled: bool| {
        json!({
            "actions": [{"id": "action", "enabled": true}],
            "events": [{
                "id": "event", "enabled": enabled, "trigger": "live.chat",
                "filters": [], "actionIds": ["action"],
            }],
        })
    };
    service.replace_snapshot(&snapshot(true));
    let event = json!({"type": "live.chat", "user": {"uniqueId": "alice"}});
    let record = service
        .matching_events(&event)
        .pop()
        .expect("record matches while enabled");
    assert!(service.is_record_live(&record));
    // Disabled between match and execution: stale, must not execute.
    service.replace_snapshot(&snapshot(false));
    assert!(!service.is_record_live(&record));
    // Removed entirely: stale as well.
    service.replace_snapshot(&json!({"actions": [], "events": []}));
    assert!(!service.is_record_live(&record));
    // Records without identity never execute.
    assert!(!service.is_record_live(&json!({"enabled": true})));
}

#[test]
fn queued_matches_bind_exact_dependencies_and_reject_identical_delete_recreate() {
    let service = AutomationService::default();
    let snapshot = json!({"actions":[{"id":"action","enabled":true,"typeId":"core.log","config":{"message":"original"}}],"events":[{"id":"event","enabled":true,"trigger":"live.chat","filters":[],"actionIds":["action"]}]});
    let input = json!({"type":"live.chat"});
    service.replace_snapshot(&snapshot);
    let original = service.matching_records(&input).pop().unwrap();
    assert!(service.is_match_live(&original));
    // No-op read/projection refresh preserves admission tokens.
    service.replace_snapshot(&snapshot);
    assert!(service.is_match_live(&original));
    service.upsert_action(json!({"id":"unrelated","enabled":true,"typeId":"core.log"}));
    assert!(service.is_match_live(&original));
    service.upsert_action(snapshot["actions"][0].clone());
    assert!(!service.is_match_live(&original));
    assert!(!service.is_step_live(&original, &original.actions[0]));
    let current = service.matching_records(&input).pop().unwrap();
    service.remove_event("event");
    service.upsert_event(snapshot["events"][0].clone());
    assert!(!service.is_match_live(&current));
    let current = service.matching_records(&input).pop().unwrap();
    service.remove_action("action");
    service.upsert_action(snapshot["actions"][0].clone());
    service.upsert_event(snapshot["events"][0].clone());
    assert!(!service.is_match_live(&current));
    let current = service.matching_records(&input).pop().unwrap();
    let mut changed = snapshot["events"][0].clone();
    changed["filters"] = json!([{"field":"user.uniqueId","operator":"eq","value":"other"}]);
    service.upsert_event(changed);
    assert!(!service.is_match_live(&current));
}

#[test]
fn persisted_revision_changes_cancel_tokens_even_when_the_body_is_identical() {
    use crate::collaboration::{ResourceKind, ResourceVersion};
    let service = AutomationService::default();
    let snapshot = json!({"actions":[{"id":"same","enabled":true,"typeId":"core.log"}],"events":[{"id":"same","enabled":true,"trigger":"live.chat","filters":[],"actionIds":["same"]}]});
    let mut versions = vec![
        ResourceVersion {
            kind: ResourceKind::Automation,
            scope: "action".into(),
            id: "same".into(),
            revision: "1".into(),
        },
        ResourceVersion {
            kind: ResourceKind::Automation,
            scope: "event".into(),
            id: "same".into(),
            revision: "1".into(),
        },
    ];
    service.replace_snapshot_versioned(&snapshot, &versions);
    let token = service
        .matching_records(&json!({"type":"live.chat"}))
        .pop()
        .unwrap();
    versions[0].revision = "2".into();
    service.replace_snapshot_versioned(&snapshot, &versions);
    assert!(!service.is_match_live(&token));
    let token = service
        .matching_records(&json!({"type":"live.chat"}))
        .pop()
        .unwrap();
    versions[1].revision = "2".into();
    service.replace_snapshot_versioned(&snapshot, &versions);
    assert!(!service.is_match_live(&token));
    let token = service
        .matching_records(&json!({"type":"live.chat"}))
        .pop()
        .unwrap();
    service.index.write().unwrap().sequence = u64::MAX;
    service.upsert_action(snapshot["actions"][0].clone());
    assert!(!service.is_match_live(&token));
    assert!(service
        .matching_records(&json!({"type":"live.chat"}))
        .is_empty());
}
