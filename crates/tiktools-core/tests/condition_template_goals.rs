//! Condition templates exercise the public automation service without changing the control API.

use serde_json::json;
use tiktools_core::services::AutomationService;

#[test]
fn chat_command_presets_use_exact_tokens_and_optional_arguments() {
    let service = AutomationService::default();
    service.upsert_event(json!({
        "id":"specific-command","enabled":true,"trigger":"live.chat","actionIds":[],
        "filters":[
            {"path":"event.data.prefix","operator":"eq-text","value":"!"},
            {"path":"event.data.command","operator":"eq-text","value":"hello"}
        ]
    }));
    for (comment, expected) in [
        ("!hello", 1),
        ("!HELLO Ana", 1),
        ("!helloworld", 0),
        ("/hello", 0),
        ("say !hello", 0),
    ] {
        let mut event = json!({"type":"live.chat","data":{"comment":comment}});
        tiktools_contracts::canonicalize_chat_event(&mut event);
        assert_eq!(service.matching_events(&event).len(), expected, "{comment}");
    }
}

#[test]
fn canonical_like_goals_match_observed_totals_only_on_the_current_topic() {
    let service = AutomationService::default();
    let legacy = tiktools_contracts::event_catalog::legacy_live_trigger("live.like").unwrap();
    let filters = json!([
        {"path":"event.data.aggregation.global.previous","operator":"lt","value":"150"},
        {"path":"event.data.aggregation.global.total","operator":"gte","value":"150"}
    ]);
    for (id, trigger) in [("generic-goal", "live.like"), ("retired-goal", legacy)] {
        service.upsert_event(json!({
            "id":id,"enabled":true,"trigger":trigger,"filters":filters,"actionIds":[]
        }));
    }
    for (trigger, expected) in [(legacy, 0), ("live.like", 1)] {
        for (previous, total, count) in [(0, 45, 0), (105, 150, expected), (150, 450, 0)] {
            let event = json!({
                "type":trigger,"data":{"aggregation":{"global":{"previous":previous,"total":total}}}
            });
            assert_eq!(service.matching_events(&event).len(), count);
        }
        let without_observed_totals = json!({"type":trigger,"data":{"count":150,"total":150}});
        assert!(service.matching_events(&without_observed_totals).is_empty());
    }
}
