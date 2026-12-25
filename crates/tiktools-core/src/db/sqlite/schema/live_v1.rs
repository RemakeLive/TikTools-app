//! The metric namespace changes without changing the producer, scoring unit or owner.
//! Keep event IDs opaque except for the native vote key produced by the chat handler.
use super::{Connection, DatabaseError};
use rusqlite::{params, OptionalExtension, TransactionBehavior};
use serde_json::Value;

fn metric(name: &str) -> Option<&'static str> {
    tiktools_contracts::event_catalog::EVENTS
        .iter()
        .find(|entry| entry.legacy_id == Some(name))
        .map(|entry| entry.id)
        .filter(|id| {
            matches!(
                *id,
                "live.chat"
                    | "live.gift"
                    | "live.like"
                    | "live.share"
                    | "live.follow"
                    | "live.join"
                    | "live.social"
                    | "live.repost"
            )
        })
}

fn rewrite(value: Option<&mut Value>) -> bool {
    let Some(key) = value else { return false };
    let Some(replacement) = key.as_str().and_then(metric) else {
        return false;
    };
    *key = Value::from(replacement);
    true
}

fn migrate_document(document: &mut Value, pointer: &str) -> Result<bool, DatabaseError> {
    let mut changed = false;
    if let Some(sources) = document.pointer_mut(pointer).and_then(Value::as_array_mut) {
        for source in sources {
            changed |= rewrite(source.get_mut("source"));
        }
    }
    // User names, option IDs and custom keys may look exactly like a topic.
    // Only event-type rankings derive their participant identity from the source.
    if pointer == "/definition/sources"
        && document
            .pointer("/definition/groupBy")
            .and_then(Value::as_str)
            == Some("event_type")
    {
        if let Some(entries) = document
            .pointer_mut("/snapshot/entries")
            .and_then(Value::as_array_mut)
        {
            let mut keys = std::collections::HashSet::new();
            for entry in entries {
                // Event-type rows default their display label to the source key.
                // Rewrite that generated label with the key, but preserve any
                // independently supplied presentation label.
                let original_key = entry.get("key").and_then(Value::as_str);
                if let Some(replacement) = original_key.and_then(metric) {
                    if entry.get("label").and_then(Value::as_str) == original_key {
                        entry["label"] = Value::from(replacement);
                    }
                }
                changed |= rewrite(entry.get_mut("key"));
                if let Some(key) = entry.get("key").and_then(Value::as_str) {
                    if !keys.insert(key) {
                        return Err(DatabaseError::Invalid(
                            "duplicate LIVE ranking checkpoint key".into(),
                        ));
                    }
                }
            }
        }
        if let Some(events) = document
            .get_mut("windowEvents")
            .and_then(Value::as_array_mut)
        {
            for event in events {
                changed |= rewrite(event.get_mut(1));
            }
        }
    }
    Ok(changed)
}

fn active_trigger(name: &str) -> Option<&'static str> {
    tiktools_live::canonical_trigger(name).filter(|id| tiktools_live::is_live_trigger(id))
}

fn native_platform_filter() -> Value {
    serde_json::json!({
        "path": "event.platform",
        "operator": "eq",
        "value": crate::live_platforms::TIKTOK_PROVIDER_ID,
    })
}

#[cfg(test)]
fn is_native_platform_filter(filter: &Value) -> bool {
    filter.get("path").and_then(Value::as_str) == Some("event.platform")
        && filter.get("operator").and_then(Value::as_str) == Some("eq")
        && filter.get("value").and_then(Value::as_str)
            == Some(crate::live_platforms::TIKTOK_PROVIDER_ID)
}

/// Only the record's own keys count: runtime authority and provenance live in
/// separate tables, so an inline key signals an owner export whose approval or
/// signature scope may bind the legacy trigger itself.
fn record_has_authority_key(document: &Value) -> bool {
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

fn ambiguous_live_reference(value: &Value) -> bool {
    static AMBIGUOUS: std::sync::OnceLock<regex::Regex> = std::sync::OnceLock::new();
    let pattern = AMBIGUOUS.get_or_init(|| {
        regex::Regex::new(r"tiktok\.|\b(?:event\.type|match\b)").expect("valid regex")
    });
    serde_json::to_string(value).is_ok_and(|json| pattern.is_match(&json))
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

fn sensitive_type_or_platform_path(filters: &[&[Value]]) -> bool {
    static SENSITIVE: std::sync::OnceLock<regex::Regex> = std::sync::OnceLock::new();
    let pattern = SENSITIVE.get_or_init(|| {
        regex::Regex::new(r"^(?:event\.)?(?:type|platform)$").expect("valid regex")
    });
    filters
        .iter()
        .flat_map(|filters| filters.iter())
        .any(|filter| {
            filter
                .get("path")
                .and_then(Value::as_str)
                .is_some_and(|path| {
                    let normalized: String = path
                        .trim()
                        .chars()
                        .filter(|c| !matches!(c, '{' | '}') && !c.is_whitespace())
                        .collect();
                    pattern.is_match(&normalized)
                })
        })
}

fn scoped_behavior_event(
    document: &Value,
    canonical: &str,
    filters: &[Value],
    groups: Option<&Vec<Value>>,
) -> Option<Value> {
    let mut migrated = document.clone();
    let object = migrated.as_object_mut()?;
    object.insert("trigger".into(), Value::from(canonical));
    let guard = native_platform_filter();
    let groups = groups.cloned().unwrap_or_default();
    if groups.is_empty() {
        if document.get("matchMode").and_then(Value::as_str) != Some("or") && filters.len() < 12 {
            let mut scoped = filters.to_vec();
            scoped.push(guard);
            object.insert("filters".into(), Value::Array(scoped));
        } else {
            object.insert("anyOf".into(), serde_json::json!([[guard]]));
        }
        return Some(migrated);
    }
    let mut scoped_groups = Vec::with_capacity(groups.len());
    for group in &groups {
        let filters = valid_filters(Some(group))?;
        if filters.is_empty() || filters.len() >= 12 {
            return None;
        }
        let mut scoped = filters.to_vec();
        scoped.push(guard.clone());
        scoped_groups.push(Value::Array(scoped));
    }
    object.insert("anyOf".into(), Value::Array(scoped_groups));
    Some(migrated)
}

fn action_review_state(
    tx: &rusqlite::Transaction<'_>,
) -> Result<
    (
        std::collections::BTreeSet<String>,
        std::collections::BTreeSet<String>,
    ),
    DatabaseError,
> {
    let mut statement = tx.prepare("SELECT payload_json FROM behavior_actions")?;
    let rows = statement.query_map([], |row| row.get::<_, String>(0))?;
    let mut all = std::collections::BTreeSet::new();
    let mut sensitive = std::collections::BTreeSet::new();
    for row in rows {
        let document: Value = serde_json::from_str(&row?)?;
        let Some(id) = document.get("id").and_then(Value::as_str) else {
            continue;
        };
        all.insert(id.to_owned());
        if ambiguous_live_reference(document.get("config").unwrap_or(&Value::Null)) {
            sensitive.insert(id.to_owned());
        }
    }
    Ok((all, sensitive))
}

/// Convert one stored behavior event without widening its source authority.
/// Legacy `tiktok.*` inputs were necessarily produced by the integrated
/// provider, so the generic trigger carries that provider restriction. Rules
/// whose actions or expressions mention the event type, platform or captures
/// are left for the offline reviewed migration because the canonical payload
/// can change those references.
fn migrate_behavior_event(
    document: &Value,
    action_ids: &std::collections::BTreeSet<String>,
    sensitive_actions: &std::collections::BTreeSet<String>,
) -> Option<Value> {
    let trigger = document.get("trigger").and_then(Value::as_str)?;
    let canonical = active_trigger(trigger)?;
    if record_has_authority_key(document) {
        return None;
    }
    if let Some(ids) = document.get("actionIds") {
        let ids = ids.as_array()?;
        if ids.iter().any(|id| {
            id.as_str()
                .is_none_or(|id| !action_ids.contains(id) || sensitive_actions.contains(id))
        }) {
            return None;
        }
    }
    let filters = valid_filters(document.get("filters"))?;
    let groups = match document.get("anyOf") {
        None => None,
        Some(Value::Array(groups)) if groups.len() <= 4 => Some(groups),
        Some(_) => return None,
    };
    let group_filters = match groups {
        None => Vec::new(),
        Some(groups) => groups
            .iter()
            .map(|group| valid_filters(Some(group)))
            .collect::<Option<Vec<_>>>()?,
    };
    let mut all_filters = vec![filters];
    all_filters.extend(group_filters.iter().copied());
    if sensitive_type_or_platform_path(&all_filters)
        || ambiguous_live_reference(&serde_json::json!({
            "filters": filters,
            "anyOf": groups,
        }))
    {
        return None;
    }
    scoped_behavior_event(document, canonical, filters, groups)
}

/// Events bound to a stored execution approval — as the approved resource or
/// as a manifest dependency — keep their legacy definition: rewriting their
/// trigger would change the content digest the approval compares against and
/// silently stop a previously approved enabled rule. Their legacy triggers
/// keep matching through the platform-aware compatibility crossing, so the
/// owner can review and migrate them deliberately later.
fn approval_bound_event_ids(
    tx: &rusqlite::Transaction<'_>,
) -> Result<std::collections::HashSet<String>, DatabaseError> {
    let mut ids = std::collections::HashSet::new();
    let mut query = tx.prepare(
        "SELECT resource_id FROM behavior_execution_approvals WHERE scope='event'
         UNION SELECT definition_id FROM behavior_execution_approval_dependencies WHERE definition_scope='event'",
    )?;
    let rows = query.query_map([], |row| row.get::<_, String>(0))?;
    for id in rows {
        ids.insert(id?);
    }
    Ok(ids)
}

fn migrate_behavior_events(tx: &rusqlite::Transaction<'_>) -> Result<(), DatabaseError> {
    let (action_ids, sensitive_actions) = action_review_state(tx)?;
    let approval_bound = approval_bound_event_ids(tx)?;
    let mut select = tx.prepare(
        "SELECT rowid,id,payload_json FROM behavior_events WHERE rowid>?1 ORDER BY rowid LIMIT 1",
    )?;
    let mut update = tx.prepare("UPDATE behavior_events SET payload_json=?1 WHERE rowid=?2")?;
    let mut version_read = tx.prepare(
        "SELECT revision FROM control_resource_versions WHERE kind='automation' AND scope='event' AND resource_id=?1",
    )?;
    let mut version_write = tx.prepare(
        "INSERT INTO control_resource_versions(kind,scope,resource_id,revision,deleted) VALUES ('automation','event',?1,?2,0)
         ON CONFLICT(kind,scope,resource_id) DO UPDATE SET revision=excluded.revision,deleted=0",
    )?;
    let mut outbox = tx.prepare(
        "INSERT INTO control_resource_outbox(kind,scope,resource_id,revision,change,committed_at) VALUES ('automation','event',?1,?2,'schema-migrated',?3)",
    )?;
    let mut last = i64::MIN;
    loop {
        let next = select.query_row([last], |row| {
            Ok((
                row.get::<_, i64>(0)?,
                row.get::<_, String>(1)?,
                row.get::<_, String>(2)?,
            ))
        });
        let (rowid, id, json) = match next {
            Err(rusqlite::Error::QueryReturnedNoRows) => break,
            value => value?,
        };
        last = rowid;
        if approval_bound.contains(&id) {
            continue;
        }
        let document: Value = serde_json::from_str(&json)?;
        if let Some(migrated) = migrate_behavior_event(&document, &action_ids, &sensitive_actions) {
            // Rewriting the stored definition is an ordinary write as far as
            // concurrency is concerned: advance the resource revision and
            // record the change in the same transaction so a client holding
            // the pre-upgrade revision conflicts instead of silently
            // overwriting the migrated rule, and synced devices replicate the
            // migration through the resource outbox.
            update.execute(params![serde_json::to_string(&migrated)?, rowid])?;
            let previous = version_read
                .query_row([&id], |row| row.get::<_, i64>(0))
                .optional()?
                .unwrap_or(0);
            let next_revision = previous
                .checked_add(1)
                .ok_or_else(|| DatabaseError::Invalid("automation revision exhausted".into()))?;
            version_write.execute(params![id, next_revision])?;
            outbox.execute(params![id, next_revision, crate::db::sqlite::util::now()])?;
        }
    }
    Ok(())
}

pub(super) fn migrate(db: &mut Connection) -> Result<(), DatabaseError> {
    let tx = db.transaction_with_behavior(TransactionBehavior::Immediate)?;
    for (table, column, pointer) in [
        ("aggregation_definitions", "definition_json", "/sources"),
        (
            "aggregation_session_checkpoints",
            "checkpoint_json",
            "/definition/sources",
        ),
    ] {
        // Process one checkpoint at a time. The JSON also contains scores up to
        // u64::MAX, which must never pass through floating-point SQL arithmetic.
        let mut select = tx.prepare(&format!(
            "SELECT rowid,{column} FROM {table} WHERE schema_version=1 AND rowid>?1 ORDER BY rowid LIMIT 1"
        ))?;
        let mut update = tx.prepare(&format!("UPDATE {table} SET {column}=?1 WHERE rowid=?2"))?;
        let mut last = i64::MIN;
        loop {
            let next = select.query_row([last], |row| {
                Ok((row.get::<_, i64>(0)?, row.get::<_, String>(1)?))
            });
            let (id, json) = match next {
                Err(rusqlite::Error::QueryReturnedNoRows) => break,
                value => value?,
            };
            last = id;
            let mut document: Value = serde_json::from_str(&json)?;
            if migrate_document(&mut document, pointer)? {
                update.execute(params![serde_json::to_string(&document)?, id])?;
            }
        }
    }
    migrate_behavior_events(&tx)?;
    // No OR REPLACE. If two receipts would converge, roll back the entire
    // transaction instead of erasing a participant or applying a score twice.
    tx.execute_batch(
        "UPDATE competition_scored_contributions SET source='live.' || substr(source,8)
         WHERE source IN ('tiktok.gift','tiktok.like','tiktok.share');
         UPDATE competition_contributions SET event_identity='live.chat:' || substr(event_identity,13)
         WHERE event_identity GLOB 'tiktok.chat:[0-9]*' AND substr(event_identity,13) NOT GLOB '*[^0-9]*';",
    )?;
    tx.commit()?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_event_grouping_migrates_snapshot_and_rolling_keys() {
        for group in ["event_type", "user", "custom_key", "option", "gift", "team"] {
            let mut checkpoint = serde_json::json!({
                "definition":{"groupBy":group,"sources":[{"source":"tiktok.like"}]},
                "snapshot":{"entries":[{"key":"tiktok.like","score":15}]},
                "windowEvents":[[1,"tiktok.like",7],[2,"tiktok.like",8]]
            });
            checkpoint["snapshot"]["entries"][0]["label"] =
                checkpoint["snapshot"]["entries"][0]["key"].clone();
            let expected = if group == "event_type" {
                "live.like"
            } else {
                "tiktok.like"
            };
            assert!(migrate_document(&mut checkpoint, "/definition/sources").unwrap());
            assert!(!migrate_document(&mut checkpoint, "/definition/sources").unwrap());
            assert_eq!(checkpoint["snapshot"]["entries"][0]["key"], expected);
            assert_eq!(checkpoint["snapshot"]["entries"][0]["label"], expected);
            assert_eq!(
                checkpoint["windowEvents"],
                serde_json::json!([[1, expected, 7], [2, expected, 8]])
            );
        }
        let mut collision = serde_json::json!({
            "definition":{"groupBy":"event_type"},
            "snapshot":{"entries":[{"key":"tiktok.like"},{"key":"live.like"}]}
        });
        assert!(migrate_document(&mut collision, "/definition/sources").is_err());
    }

    fn fixture() -> Connection {
        let db = Connection::open_in_memory().unwrap();
        db.execute_batch(r#"
            CREATE TABLE aggregation_definitions(schema_version INTEGER, definition_json TEXT);
            CREATE TABLE aggregation_session_checkpoints(schema_version INTEGER, checkpoint_json TEXT);
            CREATE TABLE behavior_actions(payload_json TEXT);
            CREATE TABLE behavior_events(id TEXT PRIMARY KEY, payload_json TEXT);
            CREATE TABLE behavior_execution_approvals(scope TEXT, resource_id TEXT, state TEXT);
            CREATE TABLE behavior_execution_approval_dependencies(approval_scope TEXT, approval_id TEXT, position INTEGER, definition_scope TEXT, definition_id TEXT);
            CREATE TABLE control_resource_versions(kind TEXT, scope TEXT, resource_id TEXT, revision INTEGER, deleted INTEGER, PRIMARY KEY(kind,scope,resource_id));
            CREATE TABLE control_resource_outbox(cursor INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT, scope TEXT, resource_id TEXT, revision INTEGER, change TEXT, committed_at INTEGER, UNIQUE(kind,scope,resource_id,revision));
            CREATE TABLE competition_scored_contributions(source TEXT PRIMARY KEY, score TEXT);
            CREATE TABLE competition_contributions(event_identity TEXT PRIMARY KEY);
            INSERT INTO aggregation_definitions VALUES(1,'{"sources":[{"source":"tiktok.gift","metric":"gift.diamonds"},{"source":"plugin.event"}],"id":"tiktok.gift"}');
            INSERT INTO aggregation_session_checkpoints VALUES(1,'{"definition":{"sources":[{"source":"tiktok.gift"}]},"score":18446744073709551615}');
            INSERT INTO competition_scored_contributions VALUES('tiktok.gift','18446744073709551615');
            INSERT INTO competition_contributions VALUES('tiktok.chat:123'),('tiktok.chat:123-other');
        "#).unwrap();
        db
    }

    fn read(db: &Connection, query: &str) -> String {
        db.query_row(query, [], |row| row.get(0)).unwrap()
    }

    #[test]
    fn behavior_events_keep_their_original_provider_without_changing_or_semantics() {
        let original = serde_json::json!({
            "id":"event",
            "enabled":true,
            "trigger":"tiktok.chat",
            "matchMode":"or",
            "filters":[{"path":"data.comment","operator":"eq","value":"yes"}],
            "actionIds":[]
        });
        let migrated =
            migrate_behavior_event(&original, &Default::default(), &Default::default()).unwrap();
        assert_eq!(migrated["trigger"], "live.chat");
        assert_eq!(migrated["filters"], original["filters"]);
        assert_eq!(
            migrated["anyOf"],
            serde_json::json!([[{
                "path":"event.platform",
                "operator":"eq",
                "value":crate::live_platforms::TIKTOK_PROVIDER_ID,
            }]])
        );
        assert!(
            migrate_behavior_event(&migrated, &Default::default(), &Default::default()).is_none()
        );

        let alternatives = serde_json::json!({
            "trigger":"tiktok.gift",
            "matchMode":"or",
            "filters":[],
            "anyOf":[
                [{"path":"data.giftName","operator":"eq","value":"Rose"}],
                [{"path":"data.giftName","operator":"eq","value":"Heart"}]
            ]
        });
        let migrated =
            migrate_behavior_event(&alternatives, &Default::default(), &Default::default())
                .unwrap();
        assert_eq!(migrated["trigger"], "live.gift");
        assert_eq!(migrated["anyOf"][0].as_array().unwrap().len(), 2);
        assert_eq!(migrated["anyOf"][1].as_array().unwrap().len(), 2);
        assert_eq!(migrated["anyOf"][0][0], alternatives["anyOf"][0][0]);
        assert!(migrated["anyOf"][0]
            .as_array()
            .unwrap()
            .iter()
            .any(is_native_platform_filter));
        assert!(migrated["anyOf"][1]
            .as_array()
            .unwrap()
            .iter()
            .any(is_native_platform_filter));
    }

    #[test]
    fn behavior_events_without_room_for_source_restrictions_stay_on_legacy_triggers() {
        let full_group = serde_json::json!({
            "trigger":"tiktok.like",
            "anyOf":[((0..12).map(|index| serde_json::json!({
                "path":format!("data.field{index}"),
                "operator":"eq",
                "value":"yes",
            })).collect::<Vec<_>>())]
        });
        assert!(
            migrate_behavior_event(&full_group, &Default::default(), &Default::default()).is_none()
        );

        for inactive in ["tiktok.question", "tiktok.repost", "plugin.event"] {
            let document = serde_json::json!({"trigger":inactive});
            assert!(
                migrate_behavior_event(&document, &Default::default(), &Default::default())
                    .is_none()
            );
        }

        let restricted = serde_json::json!({
            "trigger":"tiktok.share",
            "anyOf":[[{
                "path":"event.platform",
                "operator":"eq",
                "value":crate::live_platforms::TIKTOK_PROVIDER_ID,
            }]]
        });
        assert!(
            migrate_behavior_event(&restricted, &Default::default(), &Default::default()).is_none()
        );
    }

    #[test]
    fn behavior_events_with_sensitive_actions_or_type_references_stay_for_review() {
        let actions = std::collections::BTreeSet::from(["safe".to_owned(), "type".to_owned()]);
        let sensitive = std::collections::BTreeSet::from(["type".to_owned()]);
        for document in [
            serde_json::json!({"trigger":"tiktok.chat","actionIds":["type"]}),
            serde_json::json!({"trigger":"tiktok.chat","actionIds":["missing"]}),
            serde_json::json!({"trigger":"tiktok.chat","persistedRevision":"1"}),
            serde_json::json!({"trigger":"tiktok.chat","filters":[{"path":"event.type","operator":"eq","value":"tiktok.chat"}]}),
            serde_json::json!({"trigger":"tiktok.chat","filters":[{"path":"match","operator":"eq","value":"yes"}]}),
        ] {
            assert!(migrate_behavior_event(&document, &actions, &sensitive).is_none());
        }
        let safe = serde_json::json!({"trigger":"tiktok.chat","filters":[],"actionIds":["safe"]});
        let migrated = migrate_behavior_event(&safe, &actions, &sensitive).unwrap();
        assert_eq!(migrated["trigger"], "live.chat");
        assert_eq!(migrated["filters"].as_array().unwrap().len(), 1);
        assert!(migrated.get("anyOf").is_none());
    }

    #[test]
    fn stored_behavior_events_migrate_once_inside_the_live_v1_transaction() {
        let mut db = fixture();
        let insert = |document: &Value| {
            db.execute(
                "INSERT INTO behavior_events(id,payload_json) VALUES (?1,?2)",
                params![
                    document.get("id").and_then(Value::as_str).unwrap(),
                    serde_json::to_string(document).unwrap()
                ],
            )
            .unwrap();
        };
        insert(&serde_json::json!({"id":"chat","trigger":"tiktok.chat","filters":[]}));
        insert(&serde_json::json!({"id":"question","trigger":"tiktok.question","filters":[]}));
        for _ in 0..2 {
            migrate(&mut db).unwrap();
            let rows: Vec<(String, Value)> = db
                .prepare("SELECT rowid,payload_json FROM behavior_events ORDER BY rowid")
                .unwrap()
                .query_map([], |row| {
                    Ok((
                        row.get::<_, i64>(0)?.to_string(),
                        serde_json::from_str::<Value>(&row.get::<_, String>(1)?).unwrap(),
                    ))
                })
                .unwrap()
                .collect::<Result<_, _>>()
                .unwrap();
            assert_eq!(rows[0].1["trigger"], "live.chat");
            assert_eq!(
                rows[0].1["filters"][0]["value"],
                crate::live_platforms::TIKTOK_PROVIDER_ID
            );
            assert!(rows[0].1.get("anyOf").is_none());
            assert_eq!(rows[1].1["trigger"], "tiktok.question");
        }
    }

    #[test]
    fn approval_bound_events_keep_their_legacy_definition() {
        let mut db = fixture();
        for (id, trigger) in [
            ("approved", "tiktok.chat"),
            ("dependent", "tiktok.gift"),
            ("free", "tiktok.like"),
        ] {
            db.execute(
                "INSERT INTO behavior_events(id,payload_json) VALUES (?1,?2)",
                params![
                    id,
                    serde_json::to_string(
                        &serde_json::json!({"id":id,"trigger":trigger,"filters":[]})
                    )
                    .unwrap()
                ],
            )
            .unwrap();
        }
        // A direct approval resource binding and an approval manifest
        // dependency binding each protect the event from rewriting.
        db.execute(
            "INSERT INTO behavior_execution_approvals VALUES('event','approved','active')",
            [],
        )
        .unwrap();
        db.execute("INSERT INTO behavior_execution_approval_dependencies VALUES('action','approval-1',0,'event','dependent')", []).unwrap();
        migrate(&mut db).unwrap();
        let trigger_of = |id: &str| -> String {
            let payload: String = db
                .query_row(
                    "SELECT payload_json FROM behavior_events WHERE id=?1",
                    [id],
                    |row| row.get(0),
                )
                .unwrap();
            serde_json::from_str::<Value>(&payload).unwrap()["trigger"]
                .as_str()
                .unwrap()
                .to_owned()
        };
        assert_eq!(trigger_of("approved"), "tiktok.chat");
        assert_eq!(trigger_of("dependent"), "tiktok.gift");
        assert_eq!(trigger_of("free"), "live.like");
    }

    #[test]
    fn migrated_events_advance_their_resource_version_and_publish_the_change() {
        let mut db = fixture();
        db.execute(
            "INSERT INTO behavior_events(id,payload_json) VALUES ('chat',?1)",
            params![serde_json::to_string(
                &serde_json::json!({"id":"chat","trigger":"tiktok.chat","filters":[]})
            )
            .unwrap()],
        )
        .unwrap();
        db.execute(
            "INSERT INTO control_resource_versions VALUES('automation','event','chat',3,0)",
            [],
        )
        .unwrap();
        migrate(&mut db).unwrap();
        let revision: i64 = db
            .query_row(
                "SELECT revision FROM control_resource_versions WHERE resource_id='chat'",
                [],
                |row| row.get(0),
            )
            .unwrap();
        assert_eq!(revision, 4);
        let (outbox_revision, change): (i64, String) = db
            .query_row(
                "SELECT revision,change FROM control_resource_outbox WHERE resource_id='chat'",
                [],
                |row| Ok((row.get(0)?, row.get(1)?)),
            )
            .unwrap();
        assert_eq!(outbox_revision, 4);
        assert_eq!(change, "schema-migrated");
        // The migration is idempotent: a second pass rewrites nothing and
        // therefore advances nothing.
        migrate(&mut db).unwrap();
        let revision_after: i64 = db
            .query_row(
                "SELECT revision FROM control_resource_versions WHERE resource_id='chat'",
                [],
                |row| row.get(0),
            )
            .unwrap();
        assert_eq!(revision_after, 4);
        let entries: i64 = db
            .query_row(
                "SELECT COUNT(*) FROM control_resource_outbox WHERE resource_id='chat'",
                [],
                |row| row.get(0),
            )
            .unwrap();
        assert_eq!(entries, 1);
    }

    #[test]
    fn repeats_without_changing_scores_scope_or_opaque_ids() {
        let mut db = fixture();
        for _ in 0..2 {
            migrate(&mut db).unwrap();
            let def: Value = serde_json::from_str(&read(
                &db,
                "SELECT definition_json FROM aggregation_definitions",
            ))
            .unwrap();
            assert_eq!(def["id"], "tiktok.gift");
            assert_eq!(def["sources"][0]["source"], "live.gift");
            assert_eq!(def["sources"][0]["metric"], "gift.diamonds");
            assert_eq!(def["sources"][1]["source"], "plugin.event");
            let checkpoint: Value = serde_json::from_str(&read(
                &db,
                "SELECT checkpoint_json FROM aggregation_session_checkpoints",
            ))
            .unwrap();
            assert_eq!(
                checkpoint["definition"]["sources"][0]["source"],
                "live.gift"
            );
            assert_eq!(checkpoint["score"], u64::MAX);
            assert_eq!(
                read(
                    &db,
                    "SELECT score FROM competition_scored_contributions WHERE source='live.gift'"
                ),
                u64::MAX.to_string()
            );
            assert_eq!(read(&db,"SELECT group_concat(event_identity) FROM (SELECT event_identity FROM competition_contributions ORDER BY event_identity)"), "live.chat:123,tiktok.chat:123-other");
        }
    }

    #[test]
    fn conflicting_receipts_leave_original_definitions_and_scores_intact() {
        let mut db = fixture();
        let before = read(&db, "SELECT definition_json FROM aggregation_definitions");
        db.execute(
            "INSERT INTO competition_scored_contributions VALUES('live.gift','5')",
            [],
        )
        .unwrap();
        assert!(migrate(&mut db).is_err());
        assert_eq!(
            read(&db, "SELECT definition_json FROM aggregation_definitions"),
            before
        );
        assert_eq!(
            read(
                &db,
                "SELECT score FROM competition_scored_contributions WHERE source='tiktok.gift'"
            ),
            u64::MAX.to_string()
        );
    }
}
