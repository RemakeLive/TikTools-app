//! The metric namespace changes without changing the producer, scoring unit or owner.
//! Keep event IDs opaque except for the native vote key produced by the chat handler.
use super::{Connection, DatabaseError};
use rusqlite::{params, TransactionBehavior};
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
            let expected = if group == "event_type" {
                "live.like"
            } else {
                "tiktok.like"
            };
            assert!(migrate_document(&mut checkpoint, "/definition/sources").unwrap());
            assert!(!migrate_document(&mut checkpoint, "/definition/sources").unwrap());
            assert_eq!(checkpoint["snapshot"]["entries"][0]["key"], expected);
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
