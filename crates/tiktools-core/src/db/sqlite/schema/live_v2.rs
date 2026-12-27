//! Converts already-materialized owner rules at the storage upgrade boundary.
//! Compatibility for imports and dispatch stays outside this migration.
use super::{live_v1, Connection, DatabaseError};
use crate::control::owner_library::live_import::{convert, importable_action};
use rusqlite::{params, OptionalExtension, TransactionBehavior};
use serde_json::Value;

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
            if document.get("id").and_then(Value::as_str) != Some(id.as_str())
                || authority.as_deref() != Some("owner")
                || approvals.contains(&id)
            {
                needs_review += 1;
                continue;
            }
            let Some(migrated) = convert(&document, canonical) else {
                needs_review += 1;
                continue;
            };
            // Older standalone rules omitted the list. As in live_v1,
            // absence means no dependencies. An explicit null is malformed.
            let ids: &[Value] = match document.get("actionIds") {
                None => &[],
                Some(Value::Array(ids)) => ids,
                Some(_) => {
                    needs_review += 1;
                    continue;
                }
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
                    .is_some_and(|action: &Value| {
                        action.get("id").and_then(Value::as_str) == Some(id)
                            && importable_action(action)
                    })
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
    fn keeps_type_expressions_and_ambiguous_or_unknown_actions_for_review() {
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
        assert!(importable_action(
            &json!({"typeId":"core.log","config":{"message":"unchanged"}})
        ));
        assert!(!importable_action(
            &json!({"typeId":"core.log","config":{"message":"{{type}}"}})
        ));
        assert!(!importable_action(
            &json!({"typeId":"core.log","config":{"message":"{{match.0}}"}})
        ));
        assert!(!importable_action(
            &json!({"typeId":"unknown.run","config":{"message":"literal"}})
        ));
    }
}
