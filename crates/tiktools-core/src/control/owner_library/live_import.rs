//! Pure LIVE import preview policy shared by storage upgrades and import clients.
use super::{OwnerLibraryEntry, OWNER_LIBRARY_MAX_BYTES};
use crate::control::OperationError;
use schemars::JsonSchema;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use tiktools_contracts::event_catalog::{canonical_live_trigger, is_retired_live_trigger};

pub const LIVE_IMPORT_PREVIEW_VERSION: u32 = 1;

#[derive(Clone, Debug, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct OwnerLiveImportPreviewRequest {
    pub version: u32,
    pub entries: Vec<OwnerLibraryEntry>,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
#[serde(rename_all = "kebab-case")]
pub enum LiveImportStatus {
    Unchanged,
    #[serde(rename = "canonical-tiktok-scoped")]
    CanonicalTikTokScoped,
    LegacyReviewRequired,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct OwnerLiveImportPreview {
    pub version: u32,
    pub entries: Vec<OwnerLibraryEntry>,
    pub statuses: Vec<LiveImportStatus>,
}

/// Prepare a fresh graph before it is shown for review. This does not grant
/// authority or rewrite stored, approved, or submitted command bodies.
pub fn preview_owner_live_import(
    input: OwnerLiveImportPreviewRequest,
) -> Result<OwnerLiveImportPreview, OperationError> {
    if input.version != LIVE_IMPORT_PREVIEW_VERSION {
        return Err(OperationError::invalid(
            "unsupported LIVE import preview version",
        ));
    }
    if input.entries.is_empty()
        || input.entries.len() > 32
        || input.entries.iter().any(|entry| entry.actions.len() > 8)
        || serde_json::to_vec(&input).map_or(true, |bytes| bytes.len() > OWNER_LIBRARY_MAX_BYTES)
    {
        return Err(OperationError::invalid(
            "LIVE import preview exceeds its graph budget",
        ));
    }
    let mut entries = input.entries;
    let statuses = entries
        .iter_mut()
        .map(|entry| {
            let Some(trigger) = entry
                .event
                .get("trigger")
                .and_then(Value::as_str)
                .filter(|trigger| is_retired_live_trigger(trigger.trim()))
            else {
                return LiveImportStatus::Unchanged;
            };
            let exact_actions = entry
                .event
                .get("actionIds")
                .and_then(Value::as_array)
                .is_some_and(|ids| {
                    ids.len() == entry.actions.len()
                        && ids.iter().zip(&entry.actions).all(|(id, action)| {
                            id.is_string()
                                && action.get("id") == Some(id)
                                && importable_action(action)
                        })
                });
            if exact_actions {
                if let Some(event) = canonical_live_trigger(trigger)
                    .and_then(|canonical| convert(&entry.event, canonical))
                {
                    entry.event = event;
                    return LiveImportStatus::CanonicalTikTokScoped;
                }
            }
            // Freeze a disabled draft before review and command hashing. Keep
            // the original trigger, conditions and action configuration so
            // an owner can resolve the ambiguity without losing the source.
            for record in std::iter::once(&mut entry.event).chain(&mut entry.actions) {
                if record.get("enabled").and_then(Value::as_bool) == Some(true) {
                    record["enabled"] = Value::Bool(false);
                }
            }
            LiveImportStatus::LegacyReviewRequired
        })
        .collect();
    Ok(OwnerLiveImportPreview {
        version: input.version,
        entries,
        statuses,
    })
}

fn native_platform_filter() -> Value {
    serde_json::json!({
        "path": "event.platform",
        "operator": "eq",
        "value": crate::live_platforms::TIKTOK_PROVIDER_ID,
    })
}

/// Only the record's own keys count: runtime authority and provenance live in
/// separate tables, so an inline key signals an owner export whose approval or
/// signature scope may bind the legacy trigger itself.
pub(crate) fn record_has_authority_key(document: &Value) -> bool {
    document.as_object().is_some_and(|object| {
        object.keys().any(|key| {
            let key = key.to_ascii_lowercase();
            key.contains("approval")
                || key.contains("authority")
                || key.contains("signature")
                || key.contains("persistedrevision")
        })
    })
}

fn valid_filters(value: Option<&Value>) -> Option<&[Value]> {
    let filters = match value {
        None => return Some(&[]),
        Some(Value::Array(filters)) if filters.len() <= 12 => filters,
        Some(_) => return None,
    };
    filters
        .iter()
        .all(|filter| {
            filter
                .get("path")
                .and_then(Value::as_str)
                .is_some_and(|path| !path.trim().is_empty() && path.len() <= 200)
        })
        .then_some(filters)
}

fn scoped_behavior_event(
    document: &Value,
    canonical: &str,
    filters: &[Value],
    groups: &[Value],
) -> Option<Value> {
    let require_all = match document.get("matchMode") {
        None => true,
        Some(mode) if mode == "and" => true,
        Some(mode) if mode == "or" => false,
        _ => return None,
    };
    let guard = native_platform_filter();
    // A type predicate is equivalent only when it compares the record's own
    // trigger verbatim. Never substitute inside user data, lists or aliases.
    let old_type = document
        .get("trigger")
        .and_then(Value::as_str)
        .map(|trigger| serde_json::json!({"path":"event.type","operator":"eq","value":trigger}));
    let rewrite = |rows: &[Value]| {
        let mut guarded = false;
        let mut changed = Vec::with_capacity(rows.len());
        for row in rows {
            let mut next = row.clone();
            if row == &guard && !guarded {
                guarded = true;
            } else if Some(row) == old_type.as_ref() {
                next["value"] = Value::from(canonical);
            } else if !payload_filter(row) {
                return None;
            }
            changed.push(next);
        }
        Some((changed, guarded))
    };
    let (mut main, main_guard) = rewrite(filters)?;
    if main_guard && !require_all {
        return None;
    }
    let mut branches = Vec::with_capacity(groups.len());
    let mut guarded_branches = 0;
    for group in groups {
        let (rows, guarded) = rewrite(valid_filters(Some(group))?)?;
        if rows.is_empty() {
            return None;
        }
        guarded_branches += usize::from(guarded);
        branches.push(rows);
    }
    if guarded_branches > 0 {
        if main_guard || guarded_branches != branches.len() {
            return None;
        }
    } else if !main_guard {
        // Keep indices intact. Never insert a provider as a standalone OR option.
        if branches.is_empty() {
            if require_all && main.len() < 12 {
                main.push(guard);
            } else {
                branches.push(vec![guard]);
            }
        } else {
            for rows in &mut branches {
                if rows.len() >= 12 {
                    return None;
                }
                rows.push(guard.clone());
            }
        }
    }
    let mut migrated = document.clone();
    let object = migrated.as_object_mut()?;
    object.insert("trigger".into(), Value::from(canonical));
    if !main.is_empty() {
        object.insert("filters".into(), Value::Array(main));
    }
    if !branches.is_empty() {
        object.insert(
            "anyOf".into(),
            Value::Array(branches.into_iter().map(Value::Array).collect()),
        );
    }
    Some(migrated)
}

/// Migrating changes the event type and adds a filter capture. Only accept
/// known action configurations whose output cannot depend on either change.
/// The stored action and its identity remain intact, even when shared.
pub(crate) fn importable_action(action: &Value) -> bool {
    if record_has_authority_key(action) {
        return false;
    }
    let Some(config) = action.get("config").and_then(Value::as_object) else {
        return false;
    };
    let number =
        |field: &str| crate::helpers::number_value(config.get(field)).filter(|n| n.is_finite());
    let text = |field: &str| config.get(field).and_then(Value::as_str);
    match action.get("typeId").and_then(Value::as_str) {
        Some("core.log") => config.len() == 1 && text("message").is_some_and(payload_template),
        Some("core.delay") => {
            config.len() == 1 && number("ms").is_some_and(|ms| (0.0..=60_000.0).contains(&ms))
        }
        Some(kind @ ("core.points" | "core.points.subtract")) => {
            let field = if kind == "core.points" {
                "delta"
            } else {
                "amount"
            };
            config.len() == 2
                && text("uniqueId").is_some_and(|id| !id.trim().is_empty() && payload_template(id))
                && number(field).is_some_and(|value| value != 0.0)
        }
        _ => false,
    }
}

fn payload_template(mut rest: &str) -> bool {
    while let Some((_, expression)) = rest.split_once("{{") {
        let Some((path, tail)) = expression.split_once("}}") else {
            return false;
        };
        if !payload_path(path.trim()) {
            return false;
        }
        rest = tail;
    }
    true
}

fn payload_filter(filter: &Value) -> bool {
    filter
        .get("path")
        .and_then(Value::as_str)
        .is_some_and(payload_path)
}

fn payload_path(path: &str) -> bool {
    let path = path.strip_prefix("event.").unwrap_or(path);
    ["data.", "user."].iter().any(|prefix| {
        path.strip_prefix(prefix).is_some_and(|tail| {
            tail.split('.').all(|part| {
                !part.is_empty()
                    && part
                        .bytes()
                        .all(|byte| byte.is_ascii_alphanumeric() || byte == b'_')
            })
        })
    })
}

pub(crate) fn convert(document: &Value, canonical: &str) -> Option<Value> {
    if record_has_authority_key(document)
        || document.get("condition").is_some()
        || document.get("conditions").is_some()
    {
        return None;
    }
    let filters = valid_filters(document.get("filters"))?;
    let groups: &[Value] = match document.get("anyOf") {
        None => &[],
        Some(Value::Array(groups)) if groups.len() <= 4 => groups,
        _ => return None,
    };
    scoped_behavior_event(document, canonical, filters, groups)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn preview_preserves_existing_mandatory_native_guards_once() {
        let legacy = tiktools_contracts::event_catalog::legacy_live_trigger("live.chat").unwrap();
        let guard = native_platform_filter();
        let row = json!({"path":"data.comment","operator":"eq","value":"hello","as":"message"});
        let mut full = vec![json!({"path":"user.nickname","operator":"eq","value":"Luna"}); 11];
        full.insert(4, guard.clone());
        for mut event in [
            json!({"filters":[row,guard]}),
            json!({"filters":[guard,row],"anyOf":[[row],[row,row]]}),
            json!({"matchMode":"and","filters":full,"anyOf":[]}),
            json!({"matchMode":"or","filters":[row],"anyOf":[[row,guard],full]}),
        ] {
            event["trigger"] = json!(legacy);
            event["actionIds"] = json!(["log"]);
            let graph = OwnerLibraryEntry {
                event,
                actions: vec![
                    json!({"id":"log","typeId":"core.log","config":{"message":"{{user.nickname}}"}}),
                ],
            };
            let mut expected = graph.clone();
            expected.event["trigger"] = json!("live.chat");
            let mut entries = vec![graph];
            for status in [
                LiveImportStatus::CanonicalTikTokScoped,
                LiveImportStatus::Unchanged,
            ] {
                let preview = preview_owner_live_import(OwnerLiveImportPreviewRequest {
                    version: LIVE_IMPORT_PREVIEW_VERSION,
                    entries,
                })
                .unwrap();
                assert_eq!(preview.statuses, [status]);
                assert_eq!(preview.entries.as_slice(), std::slice::from_ref(&expected));
                entries = preview.entries;
            }
        }
    }

    #[test]
    fn preview_freezes_ambiguous_drafts_without_removing_the_provider_filter() {
        let legacy = tiktools_contracts::event_catalog::legacy_live_trigger("live.chat").unwrap();
        let graph = OwnerLibraryEntry {
            event: json!({
                "id":"chat", "enabled":true, "trigger":legacy,
                "filters":[native_platform_filter()], "actionIds":["log"]
            }),
            actions: vec![json!({
                "id":"log", "enabled":true, "typeId":"core.log",
                "config":{"message":"{{ event.type }}"}
            })],
        };
        let mut current = graph.clone();
        current.event["trigger"] = json!("live.chat");
        let mut expected = graph.clone();
        expected.event["enabled"] = json!(false);
        expected.actions[0]["enabled"] = json!(false);
        let mut entries = vec![graph, current.clone()];
        for _ in 0..2 {
            let preview = preview_owner_live_import(OwnerLiveImportPreviewRequest {
                version: LIVE_IMPORT_PREVIEW_VERSION,
                entries,
            })
            .unwrap();
            assert_eq!(
                preview.statuses,
                [
                    LiveImportStatus::LegacyReviewRequired,
                    LiveImportStatus::Unchanged
                ]
            );
            assert_eq!(preview.entries, [expected.clone(), current.clone()]);
            entries = preview.entries;
        }
    }

    #[test]
    fn preview_retains_ambiguous_or_partial_provider_restrictions_for_review() {
        let legacy = tiktools_contracts::event_catalog::legacy_live_trigger("live.chat").unwrap();
        let guard = native_platform_filter();
        let row = json!({"path":"data.comment","operator":"eq","value":"hello"});
        let mut listed = guard.clone();
        listed["values"] = json!(["other"]);
        let mut aliased = guard.clone();
        aliased["as"] = json!("source");
        let mut foreign = guard.clone();
        foreign["value"] = json!("other");
        for mut event in [
            json!({"matchMode":"or","filters":[row,guard]}),
            json!({"filters":[guard,row],"matchMode":"unknown"}),
            json!({"filters":[guard],"anyOf":[[guard,row]]}),
            json!({"filters":[guard,guard]}),
            json!({"filters":[aliased]}),
            json!({"filters":[listed]}),
            json!({"filters":[guard],"approval":{"id":"keep"}}),
            json!({"anyOf":[[row,guard],[row]]}),
            json!({"anyOf":[[guard],[foreign]]}),
            json!({"anyOf":[[guard],[listed]]}),
            json!({"anyOf":[[{"path":"event.type","operator":"eq","value":legacy,"as":"kind"},guard]]}),
            json!({"filters":[{"path":"event.type","operator":"eq","value":legacy,"values":["other"]}]}),
            json!({"filters":[{"path":"event.type","operator":"neq","value":legacy}]}),
            json!({"filters":[{"path":"event.type","operator":"eq","value":"live.chat"}]}),
        ] {
            event["trigger"] = json!(legacy);
            event["actionIds"] = json!([]);
            let entry = OwnerLibraryEntry {
                event,
                actions: vec![],
            };
            let preview = preview_owner_live_import(OwnerLiveImportPreviewRequest {
                version: LIVE_IMPORT_PREVIEW_VERSION,
                entries: vec![entry.clone()],
            })
            .unwrap();
            assert_eq!(preview.statuses, [LiveImportStatus::LegacyReviewRequired]);
            assert_eq!(preview.entries, [entry]);
        }
    }

    #[test]
    fn preview_scopes_payload_logs_once_and_retains_uncertain_expressions() {
        let legacy = tiktools_contracts::event_catalog::legacy_live_trigger("live.chat").unwrap();
        let preview = |graph| {
            preview_owner_live_import(OwnerLiveImportPreviewRequest {
                version: LIVE_IMPORT_PREVIEW_VERSION,
                entries: vec![graph],
            })
            .unwrap()
        };
        let mut graph = OwnerLibraryEntry {
            actions: vec![json!({"id":"log","typeId":"core.log","config":{
                "message":"{{ event.user.nickname }} · {{data.comment}}"
            }})],
            event: json!({"id":"rule","trigger":legacy,"actionIds":["log"]}),
        };
        let converted = preview(graph.clone());
        assert_eq!(
            converted.statuses,
            [LiveImportStatus::CanonicalTikTokScoped]
        );
        assert_eq!(converted.entries[0].actions, graph.actions);
        assert_eq!(converted.entries[0].event["trigger"], "live.chat");
        assert_eq!(
            converted.entries[0].event["filters"],
            json!([native_platform_filter()])
        );
        let repeat = preview(converted.entries[0].clone());
        assert_eq!(repeat.statuses, [LiveImportStatus::Unchanged]);
        assert_eq!(repeat.entries, converted.entries);
        for message in [
            "{{ user.nickname }} {{ event.type }}",
            "{{data.x || type}}",
            "{{globals.x}}",
            "{{match.0}}",
            "{{ data.x",
            "{{event.data..comment}}",
            "{{user.name[0]}}",
        ] {
            graph.actions[0]["config"]["message"] = json!(message);
            let result = preview(graph.clone());
            assert_eq!(
                result.statuses,
                [LiveImportStatus::LegacyReviewRequired],
                "{message}"
            );
            assert_eq!(result.entries[0], graph);
        }
    }

    #[test]
    fn preview_scopes_only_static_delays_and_payload_only_points() {
        let legacy = tiktools_contracts::event_catalog::legacy_live_trigger("live.gift").unwrap();
        let graph = |action: Value| OwnerLibraryEntry {
            event: json!({"id":"gift","trigger":legacy,"actionIds":["step"]}),
            actions: vec![action],
        };
        for (kind, config, safe) in [
            ("core.delay", json!({"ms":"50"}), true),
            (
                "core.points",
                json!({"uniqueId":"{{event.user.uniqueId}}","delta":5}),
                true,
            ),
            (
                "core.points.subtract",
                json!({"uniqueId":"{{user.uniqueId}}","amount":"2"}),
                true,
            ),
            (
                "core.points",
                json!({"uniqueId":"{{user.id || type}}","delta":5}),
                false,
            ),
            (
                "core.points",
                json!({"uniqueId":"{{match.0}}","delta":5}),
                false,
            ),
            (
                "core.points",
                json!({"uniqueId":"Luna","delta":"NaN"}),
                false,
            ),
            (
                "core.points.subtract",
                json!({"uniqueId":"Luna","amount":"{{data.count}}"}),
                false,
            ),
            ("core.delay", json!({"ms":10,"extra":"{{type}}"}), false),
            ("core.delay", json!({"ms":-1}), false),
            ("core.points", json!({"uniqueId":" ","delta":1}), false),
            ("core.code", json!({"source":"return event['type']"}), false),
        ] {
            let entry = graph(json!({"id":"step","typeId":kind,"config":config}));
            let preview = preview_owner_live_import(OwnerLiveImportPreviewRequest {
                version: LIVE_IMPORT_PREVIEW_VERSION,
                entries: vec![entry.clone()],
            })
            .unwrap();
            assert_eq!(preview.entries[0].actions, entry.actions);
            if safe {
                assert_eq!(preview.statuses, [LiveImportStatus::CanonicalTikTokScoped]);
                assert_eq!(preview.entries[0].event["trigger"], "live.gift");
                assert_eq!(
                    preview.entries[0].event["filters"],
                    json!([native_platform_filter()])
                );
            } else {
                assert_eq!(preview.statuses, [LiveImportStatus::LegacyReviewRequired]);
                assert_eq!(preview.entries, [entry]);
            }
        }
    }

    #[test]
    fn preview_keeps_approval_bound_graphs_intact() {
        let legacy = tiktools_contracts::event_catalog::legacy_live_trigger("live.chat").unwrap();
        let graph = OwnerLibraryEntry {
            actions: vec![json!({"id":"log","typeId":"core.log","config":{"message":"literal"}})],
            event: json!({"id":"rule","trigger":legacy,"actionIds":["log"],"approval":{"id":"kept"}}),
        };
        let result = preview_owner_live_import(OwnerLiveImportPreviewRequest {
            version: LIVE_IMPORT_PREVIEW_VERSION,
            entries: vec![graph.clone()],
        })
        .unwrap();
        assert_eq!(result.entries, [graph]);
        assert_eq!(result.statuses, [LiveImportStatus::LegacyReviewRequired]);
    }
}
