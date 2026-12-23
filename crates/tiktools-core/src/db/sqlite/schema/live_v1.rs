//! The metric namespace changes without changing the producer, scoring unit or owner.
//! Keep event IDs opaque except for the native vote key produced by the chat handler.
use super::{Connection, DatabaseError};
use rusqlite::{params, TransactionBehavior};
use serde_json::Value;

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
            let Some(sources) = document.pointer_mut(pointer).and_then(Value::as_array_mut) else {
                continue;
            };
            let mut changed = false;
            for source in sources {
                let Some(name) = source.get("source").and_then(Value::as_str) else {
                    continue;
                };
                let Some(entry) = tiktools_contracts::event_catalog::EVENTS
                    .iter()
                    .find(|entry| entry.legacy_id == Some(name))
                else {
                    continue;
                };
                if matches!(
                    entry.id,
                    "live.chat"
                        | "live.gift"
                        | "live.like"
                        | "live.share"
                        | "live.follow"
                        | "live.join"
                        | "live.social"
                        | "live.repost"
                ) {
                    source["source"] = Value::from(entry.id);
                    changed = true;
                }
            }
            if changed {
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
