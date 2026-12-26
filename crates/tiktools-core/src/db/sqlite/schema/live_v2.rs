//! Converts already-materialized owner rules at the storage upgrade boundary.
//! Compatibility for imports and dispatch stays outside this migration.
use super::{live_v1, Connection, DatabaseError};
use rusqlite::{params, OptionalExtension, TransactionBehavior};
use serde_json::Value;

fn literal_log(action: &Value) -> bool {
    if action.get("typeId").and_then(Value::as_str) != Some("core.log")
        || live_v1::record_has_authority_key(action)
    {
        return false;
    }
    let Some(config) = action.get("config").and_then(Value::as_object) else {
        return false;
    };
    config.len() == 1
        && config
            .get("message")
            .and_then(Value::as_str)
            .is_some_and(|message| !message.contains("{{"))
}

fn payload_filter(filter: &Value) -> bool {
    let path = filter
        .get("path")
        .and_then(Value::as_str)
        .unwrap_or_default();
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

fn convert(document: &Value, canonical: &str) -> Option<Value> {
    if live_v1::record_has_authority_key(document)
        || document.get("condition").is_some()
        || document.get("conditions").is_some()
    {
        return None;
    }
    let filters = live_v1::valid_filters(document.get("filters"))?;
    let groups = match document.get("anyOf") {
        None => None,
        Some(Value::Array(groups)) if groups.len() <= 4 => Some(groups),
        _ => return None,
    };
    if !filters.iter().all(payload_filter)
        || groups.into_iter().flatten().any(|group| {
            !live_v1::valid_filters(Some(group))
                .is_some_and(|filters| filters.iter().all(payload_filter))
        })
    {
        return None;
    }
    live_v1::scoped_behavior_event(document, canonical, filters, groups)
}

pub(super) fn migrate(db: &mut Connection) -> Result<(), DatabaseError> {
    let tx = db.transaction_with_behavior(TransactionBehavior::Immediate)?;
    let mut needs_review = 0;
    {
        let mut events = tx.prepare(
            "SELECT e.rowid,e.id,e.payload_json,p.authority FROM behavior_events e
             LEFT JOIN behavior_provenance p ON p.resource_id=e.id AND p.scope='event'
             WHERE e.rowid>?1 ORDER BY e.rowid LIMIT 1",
        )?;
        let mut action = tx.prepare(
            "SELECT a.payload_json FROM behavior_actions a
             JOIN behavior_provenance p ON p.resource_id=a.id AND p.scope='action'
             WHERE a.id=?1 AND p.authority='owner'",
        )?;
        let approvals = live_v1::approval_bound_event_ids(&tx)?;
        let mut last = i64::MIN;
        while let Some((rowid, id, json, authority)) = events
            .query_row([last], |row| {
                Ok((
                    row.get::<_, i64>(0)?,
                    row.get::<_, String>(1)?,
                    row.get::<_, String>(2)?,
                    row.get::<_, Option<String>>(3)?,
                ))
            })
            .optional()?
        {
            last = rowid;
            let document: Value = serde_json::from_str(&json)?;
            let Some(canonical) = document
                .get("trigger")
                .and_then(Value::as_str)
                .and_then(tiktools_contracts::event_catalog::canonical_live_trigger)
            else {
                continue;
            };
            if authority.as_deref() != Some("owner") || approvals.contains(&id) {
                needs_review += 1;
                continue;
            }
            let Some(migrated) = convert(&document, canonical) else {
                needs_review += 1;
                continue;
            };
            let Some(ids) = document.get("actionIds").and_then(Value::as_array) else {
                needs_review += 1;
                continue;
            };
            let mut safe_actions = true;
            for id in ids {
                let Some(id) = id.as_str() else {
                    safe_actions = false;
                    break;
                };
                let record = action
                    .query_row(params![id], |row| row.get::<_, String>(0))
                    .optional()?;
                if !record
                    .map(|json| serde_json::from_str(&json))
                    .transpose()?
                    .as_ref()
                    .is_some_and(literal_log)
                {
                    safe_actions = false;
                    break;
                }
            }
            if !safe_actions {
                needs_review += 1;
                continue;
            }
            super::super::behavior::migrate_live_rule(&tx, &id, &migrated)?;
        }
    }
    tx.commit()?;
    if needs_review > 0 {
        tracing::warn!(
            count = needs_review,
            "legacy LIVE rules retained for review due to ownership, approval, filters or actions"
        );
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn scopes_nested_payload_filters_without_rewriting_literal_values() {
        let event = json!({
            "matchMode": "or",
            "filters": [{"path":"event.data.comment","operator":"eq","value":"offline"}],
            "anyOf": [
                [{"path":"user.uniqueId","operator":"eq","value":"alice"}],
                [{"path":"event.data.comment","operator":"eq","value":"a past topic name"}]
            ],
            "actionIds": ["log"]
        });
        let converted = convert(&event, "live.chat").unwrap();
        assert_eq!(converted["trigger"], "live.chat");
        assert_eq!(converted["filters"], event["filters"]);
        assert_eq!(converted["actionIds"], event["actionIds"]);
        for index in 0..2 {
            assert_eq!(converted["anyOf"][index][0], event["anyOf"][index][0]);
            assert_eq!(
                converted["anyOf"][index][1],
                json!({
                    "path":"event.platform","operator":"eq","value":crate::live_platforms::TIKTOK_PROVIDER_ID,
                })
            );
        }
    }

    #[test]
    fn keeps_type_expressions_and_rendered_or_unknown_actions_for_review() {
        for path in [
            "event.type",
            "type",
            "event.platform",
            "{{event.data.comment}}",
            "event",
        ] {
            assert!(
                convert(
                    &json!({
                        "anyOf": [[{"path":path,"operator":"eq","value":"yes"}]]
                    }),
                    "live.chat"
                )
                .is_none(),
                "{path}"
            );
        }
        assert!(convert(&json!({"authority":{}}), "live.chat").is_none());
        assert!(literal_log(
            &json!({"typeId":"core.log","config":{"message":"unchanged"}})
        ));
        assert!(!literal_log(
            &json!({"typeId":"core.log","config":{"message":"{{type}}"}})
        ));
        assert!(!literal_log(
            &json!({"typeId":"core.log","config":{"message":"{{match.0}}"}})
        ));
        assert!(!literal_log(
            &json!({"typeId":"unknown.run","config":{"message":"literal"}})
        ));
    }
}
