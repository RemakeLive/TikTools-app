use super::*;
use crate::db::sqlite::plugin_sync::LocalPluginSyncIntent;
use tiktools_cloud_sync::{PluginSelection, V1Entry, V1Record};

const ORIGIN: &str = "https://cloud.example";
const KEY: &str = "acme.plugin";

struct Fixture {
    db: DatabaseManager,
    root: std::path::PathBuf,
    context: V1LocalEditContext,
    epoch: String,
    pending: V1Pending,
    intent: V1KeepLocalIntent,
}

impl Fixture {
    fn new() -> Self {
        let root = std::env::temp_dir().join(format!(
            "tt-sync-rebase-{}-{}",
            std::process::id(),
            fastrand::u64(..)
        ));
        let paths = crate::db::test_templates::materialize(&root);
        let db = DatabaseManager::new(paths);
        let context = V1LocalEditContext {
            origin: ORIGIN.into(),
            account_id: "alice".into(),
            config_generation: 7,
        };
        let epoch = "a".repeat(64);
        let selection = PluginSelection {
            schema_version: 1,
            plugin_id: KEY.into(),
            version: "1.0.0".into(),
            enabled: false,
        };
        let pending = V1Pending {
            base_revision: Some(1),
            edit: V1Edit::Put(selection.clone()),
            conflict: false,
        };
        assert_eq!(
            db.set_plugin_state_with_sync_intent(
                KEY,
                true,
                false,
                Some(LocalPluginSyncIntent {
                    origin: ORIGIN,
                    account_id: "alice",
                    config_generation: 7,
                    version: Some("1.0.0"),
                })
            )
            .unwrap(),
            1
        );
        let candidate = db
            .next_plugin_sync_intent(ORIGIN, "alice")
            .unwrap()
            .unwrap();
        assert!(db.confirm_plugin_sync_runtime(&candidate, &epoch).unwrap());
        let candidate = db
            .next_plugin_sync_intent(ORIGIN, "alice")
            .unwrap()
            .unwrap();
        assert!(db
            .receipt_plugin_sync_intent(&candidate, &epoch, &pending)
            .unwrap());
        let before = V1Entry {
            remote: Some(V1Record {
                collection: "plugin-selections".into(),
                key: KEY.into(),
                revision: 1,
                deleted: false,
                value: Some(selection.clone()),
            }),
            pending: Some(V1Pending {
                conflict: true,
                ..pending.clone()
            }),
        };
        let cloud = V1Record {
            collection: "plugin-selections".into(),
            key: KEY.into(),
            revision: 2,
            deleted: false,
            value: Some(selection),
        };
        let after = V1Entry {
            remote: Some(cloud.clone()),
            pending: Some(V1Pending {
                base_revision: Some(2),
                ..pending.clone()
            }),
        };
        let intent = serde_json::from_value(serde_json::json!({
            "formatVersion": 1, "origin": ORIGIN, "accountId": "alice", "configGeneration": 7,
            "sourceGeneration": 1, "initialRuntimeEpoch": epoch, "key": KEY, "beforeGeneration": 4,
            "before": before, "cloud": cloud, "after": after,
            "beforeDigest": "b".repeat(64), "afterDigest": "c".repeat(64),
        }))
        .unwrap();
        Self {
            db,
            root,
            context,
            epoch,
            pending,
            intent,
        }
    }
    fn proof(&self) -> V1ConflictSourceProof {
        V1ConflictSourceProof::new(1, self.epoch.clone()).unwrap()
    }
    fn prepare(&self) {
        assert!(self
            .db
            .prepare_plugin_sync_rebase(&self.context, &self.intent, &self.epoch, &self.proof())
            .unwrap());
    }
}
impl Drop for Fixture {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.root);
    }
}

#[test]
fn receipt_and_journal_update_are_atomic_across_failure_and_restart() {
    let f = Fixture::new();
    f.prepare();
    // Duplicate preparation is idempotent and reopening does not lose the intent.
    f.prepare();
    let reopened = DatabaseManager::new(f.db.paths().clone());
    assert_eq!(
        reopened.load_plugin_sync_rebase(&f.context, KEY).unwrap(),
        Some(f.intent.clone())
    );
    let db = reopened.open(&reopened.automation_path()).unwrap();
    db.execute_batch("CREATE TRIGGER fail_rebase_clear BEFORE DELETE ON plugin_sync_rebase_intents BEGIN SELECT RAISE(FAIL,'injected failure'); END;").unwrap();
    drop(db);
    assert!(reopened
        .finish_plugin_sync_rebase(&f.context, &f.intent, &f.epoch, &f.proof())
        .is_err());
    assert!(reopened.has_plugin_sync_rebase(&f.context).unwrap());
    assert!(reopened
        .validate_plugin_sync_receipt(ORIGIN, "alice", KEY, 7, &f.epoch, &f.pending)
        .unwrap());
    let db = reopened.open(&reopened.automation_path()).unwrap();
    db.execute_batch("DROP TRIGGER fail_rebase_clear;").unwrap();
    drop(db);
    assert!(reopened
        .finish_plugin_sync_rebase(&f.context, &f.intent, &f.epoch, &f.proof())
        .unwrap());
    assert!(!reopened.has_plugin_sync_rebase(&f.context).unwrap());
    assert!(!reopened
        .validate_plugin_sync_receipt(ORIGIN, "alice", KEY, 7, &f.epoch, &f.pending)
        .unwrap());
    assert!(reopened
        .validate_plugin_sync_receipt(
            ORIGIN,
            "alice",
            KEY,
            7,
            &f.epoch,
            f.intent.after().pending.as_ref().unwrap()
        )
        .unwrap());
}

#[test]
fn journal_is_scoped_to_account_and_consent_without_erasing_stale_work() {
    let f = Fixture::new();
    f.prepare();
    let other = V1LocalEditContext {
        account_id: "bob".into(),
        ..f.context.clone()
    };
    assert!(!f.db.has_plugin_sync_rebase(&other).unwrap());
    assert_eq!(f.db.load_plugin_sync_rebase(&other, KEY).unwrap(), None);
    let changed_consent = V1LocalEditContext {
        config_generation: 8,
        ..f.context.clone()
    };
    assert!(f.db.has_plugin_sync_rebase(&changed_consent).unwrap());
    assert!(f.db.load_plugin_sync_rebase(&changed_consent, KEY).is_err());
    assert!(f
        .db
        .load_plugin_sync_rebase(&f.context, "another.plugin")
        .is_err());
    assert_eq!(
        f.db.load_plugin_sync_rebase(&f.context, KEY).unwrap(),
        Some(f.intent.clone())
    );
}

#[test]
fn previous_consent_abandon_is_scoped_and_preserves_newer_sources() {
    let f = Fixture::new();
    f.prepare();
    let changed = V1LocalEditContext {
        config_generation: 8,
        ..f.context.clone()
    };
    let foreign = V1LocalEditContext {
        account_id: "bob".into(),
        ..changed.clone()
    };
    assert_eq!(
        f.db.load_plugin_sync_rebase_with_previous_consent(&foreign, KEY)
            .unwrap(),
        None
    );
    assert!(f
        .db
        .load_plugin_sync_rebase_with_previous_consent(&f.context, KEY)
        .is_err());
    assert_eq!(
        f.db.load_plugin_sync_rebase_with_previous_consent(&changed, KEY)
            .unwrap(),
        Some(f.intent.clone())
    );
    assert!(f
        .db
        .abandon_plugin_sync_rebase_with_previous_consent(&foreign, &f.intent)
        .is_err());
    assert_eq!(
        f.db.set_plugin_state_with_sync_intent(
            KEY,
            true,
            true,
            Some(LocalPluginSyncIntent {
                origin: ORIGIN,
                account_id: "bob",
                config_generation: 8,
                version: Some("1.0.0")
            })
        )
        .unwrap(),
        2
    );
    let db = f.db.open(&f.db.automation_path()).unwrap();
    db.execute_batch("CREATE TRIGGER fail_previous_consent_clear BEFORE DELETE ON plugin_sync_rebase_intents BEGIN SELECT RAISE(FAIL,'injected failure'); END;").unwrap();
    drop(db);
    assert!(f
        .db
        .abandon_plugin_sync_rebase_with_previous_consent(&changed, &f.intent)
        .is_err());
    let reopened = DatabaseManager::new(f.db.paths().clone());
    assert!(reopened.has_plugin_sync_rebase(&changed).unwrap());
    let db = reopened.open(&reopened.automation_path()).unwrap();
    db.execute_batch("DROP TRIGGER fail_previous_consent_clear;")
        .unwrap();
    drop(db);
    assert!(reopened
        .abandon_plugin_sync_rebase_with_previous_consent(&changed, &f.intent)
        .unwrap());
    assert!(!reopened
        .abandon_plugin_sync_rebase_with_previous_consent(&changed, &f.intent)
        .unwrap());
    assert_eq!(
        reopened
            .next_plugin_sync_intent(ORIGIN, "bob")
            .unwrap()
            .unwrap()
            .generation,
        2
    );
    let db = reopened.open(&reopened.automation_path()).unwrap();
    let receipts: i64 = db
        .query_row(
            "SELECT count(*) FROM plugin_sync_receipts WHERE origin=?1 AND account_id='alice'",
            [ORIGIN],
            |row| row.get(0),
        )
        .unwrap();
    assert_eq!(receipts, 1);
}

#[test]
fn newer_source_even_from_another_account_blocks_rebase() {
    let f = Fixture::new();
    f.prepare();
    assert_eq!(
        f.db.set_plugin_state_with_sync_intent(
            KEY,
            true,
            false,
            Some(LocalPluginSyncIntent {
                origin: ORIGIN,
                account_id: "bob",
                config_generation: 7,
                version: Some("1.0.0"),
            })
        )
        .unwrap(),
        2
    );
    assert!(f
        .db
        .plugin_sync_rebase_source(&f.context, &f.intent, &f.epoch)
        .unwrap()
        .is_none());
    assert!(!f
        .db
        .finish_plugin_sync_rebase(&f.context, &f.intent, &f.epoch, &f.proof())
        .unwrap());
    assert!(f.db.has_plugin_sync_rebase(&f.context).unwrap());
    assert!(f
        .db
        .next_plugin_sync_intent(ORIGIN, "bob")
        .unwrap()
        .is_some());
}

#[test]
fn restart_requires_exact_receipt_reconfirmation_for_new_epoch() {
    let f = Fixture::new();
    f.prepare();
    let reopened = DatabaseManager::new(f.db.paths().clone());
    let epoch = "d".repeat(64);
    assert!(reopened
        .plugin_sync_rebase_source(&f.context, &f.intent, &epoch)
        .unwrap()
        .is_none());
    let mut different = f.pending.clone();
    different.base_revision = Some(2);
    assert!(!reopened
        .confirm_plugin_sync_receipt_runtime(ORIGIN, "alice", KEY, 7, &epoch, &different)
        .unwrap());
    assert!(reopened
        .confirm_plugin_sync_receipt_runtime(ORIGIN, "alice", KEY, 7, &epoch, &f.pending)
        .unwrap());
    let proof = reopened
        .plugin_sync_rebase_source(&f.context, &f.intent, &epoch)
        .unwrap()
        .unwrap();
    assert!(!reopened
        .finish_plugin_sync_rebase(&f.context, &f.intent, &epoch, &f.proof())
        .unwrap());
    assert!(reopened
        .finish_plugin_sync_rebase(&f.context, &f.intent, &epoch, &proof)
        .unwrap());
    assert!(!reopened.has_plugin_sync_rebase(&f.context).unwrap());
}

#[test]
fn active_package_journal_blocks_conflict_recovery_until_it_is_reconciled() {
    let f = Fixture::new();
    f.prepare();
    let db = f.db.open(&f.db.automation_path()).unwrap();
    db.execute("INSERT INTO plugin_package_mutation_intents(plugin_id,intent_id,operation,operation_digest,phase,source_generation) VALUES (?1,?2,'update',?3,'mutating',1)",
        params![KEY, "b".repeat(64), "c".repeat(64)]).unwrap();
    drop(db);
    assert!(f
        .db
        .plugin_sync_rebase_source(&f.context, &f.intent, &f.epoch)
        .unwrap()
        .is_none());
    assert!(!f
        .db
        .finish_plugin_sync_rebase(&f.context, &f.intent, &f.epoch, &f.proof())
        .unwrap());
    assert!(f.db.has_plugin_sync_rebase(&f.context).unwrap());
    let db = f.db.open(&f.db.automation_path()).unwrap();
    db.execute(
        "DELETE FROM plugin_package_mutation_intents WHERE plugin_id=?1",
        [KEY],
    )
    .unwrap();
    drop(db);
    assert!(f
        .db
        .plugin_sync_rebase_source(&f.context, &f.intent, &f.epoch)
        .unwrap()
        .is_some());
}

#[test]
fn abandon_requires_the_exact_newer_confirmed_candidate_and_keeps_both_edits() {
    let f = Fixture::new();
    f.prepare();
    let save = |account: &str, enabled: bool| {
        f.db.set_plugin_state_with_sync_intent(
            KEY,
            true,
            enabled,
            Some(LocalPluginSyncIntent {
                origin: ORIGIN,
                account_id: account,
                config_generation: 7,
                version: Some("1.0.0"),
            }),
        )
        .unwrap()
    };
    assert_eq!(save("bob", false), 2);
    assert!(f
        .db
        .newer_plugin_sync_rebase_candidate(&f.context, &f.intent, &f.epoch)
        .unwrap()
        .is_none());
    assert_eq!(save("alice", false), 3);
    assert!(f
        .db
        .newer_plugin_sync_rebase_candidate(&f.context, &f.intent, &f.epoch)
        .unwrap()
        .is_none());
    let confirmed =
        f.db.next_plugin_sync_intent(ORIGIN, "alice")
            .unwrap()
            .unwrap();
    assert!(f
        .db
        .confirm_plugin_sync_runtime(&confirmed, &f.epoch)
        .unwrap());
    let (candidate, proof) =
        f.db.newer_plugin_sync_rebase_candidate(&f.context, &f.intent, &f.epoch)
            .unwrap()
            .unwrap();
    assert_eq!(candidate.generation, 3);
    assert!(f
        .db
        .newer_plugin_sync_rebase_candidate(&f.context, &f.intent, &"d".repeat(64))
        .unwrap()
        .is_none());
    assert_eq!(save("alice", true), 4);
    assert!(!f
        .db
        .abandon_plugin_sync_rebase(&f.context, &f.intent, &f.epoch, &candidate, &proof)
        .unwrap());
    assert!(f.db.has_plugin_sync_rebase(&f.context).unwrap());
    let confirmed =
        f.db.next_plugin_sync_intent(ORIGIN, "alice")
            .unwrap()
            .unwrap();
    assert!(f
        .db
        .confirm_plugin_sync_runtime(&confirmed, &f.epoch)
        .unwrap());
    let (candidate, proof) =
        f.db.newer_plugin_sync_rebase_candidate(&f.context, &f.intent, &f.epoch)
            .unwrap()
            .unwrap();
    let db = f.db.open(&f.db.automation_path()).unwrap();
    db.execute_batch("CREATE TRIGGER fail_abandon BEFORE DELETE ON plugin_sync_rebase_intents BEGIN SELECT RAISE(FAIL,'injected failure'); END;").unwrap();
    drop(db);
    assert!(f
        .db
        .abandon_plugin_sync_rebase(&f.context, &f.intent, &f.epoch, &candidate, &proof)
        .is_err());
    assert!(f.db.has_plugin_sync_rebase(&f.context).unwrap());
    let db = f.db.open(&f.db.automation_path()).unwrap();
    db.execute_batch("DROP TRIGGER fail_abandon;").unwrap();
    drop(db);
    assert!(f
        .db
        .abandon_plugin_sync_rebase(&f.context, &f.intent, &f.epoch, &candidate, &proof)
        .unwrap());
    assert!(!f.db.has_plugin_sync_rebase(&f.context).unwrap());
    assert_eq!(
        f.db.next_plugin_sync_intent(ORIGIN, "alice")
            .unwrap()
            .unwrap()
            .generation,
        4
    );
    let db = f.db.open(&f.db.automation_path()).unwrap();
    let old_receipt: String = db.query_row("SELECT pending_json FROM plugin_sync_receipts WHERE origin=?1 AND account_id='alice' AND plugin_id=?2", params![ORIGIN, KEY], |row| row.get(0)).unwrap();
    assert_eq!(
        serde_json::from_str::<V1Pending>(&old_receipt).unwrap(),
        f.pending
    );
}

#[test]
fn superseded_abandon_keeps_other_account_and_local_only_edits_private() {
    let f = Fixture::new();
    f.prepare();
    assert_eq!(
        f.db.superseded_plugin_sync_rebase_generation(&f.context, &f.intent)
            .unwrap(),
        None
    );
    assert_eq!(
        f.db.set_plugin_state_with_sync_intent(
            KEY,
            true,
            false,
            Some(LocalPluginSyncIntent {
                origin: ORIGIN,
                account_id: "bob",
                config_generation: 7,
                version: Some("1.0.0"),
            })
        )
        .unwrap(),
        2
    );
    assert_eq!(
        f.db.superseded_plugin_sync_rebase_generation(&f.context, &f.intent)
            .unwrap(),
        Some(2)
    );
    let foreign = V1LocalEditContext {
        account_id: "bob".into(),
        ..f.context.clone()
    };
    assert!(f
        .db
        .superseded_plugin_sync_rebase_generation(&foreign, &f.intent)
        .is_err());
    assert_eq!(
        f.db.set_plugin_state_with_sync_intent(KEY, true, true, None)
            .unwrap(),
        3
    );
    assert!(!f
        .db
        .abandon_superseded_plugin_sync_rebase(&f.context, &f.intent, 2)
        .unwrap());
    assert!(f.db.has_plugin_sync_rebase(&f.context).unwrap());
    assert_eq!(
        f.db.superseded_plugin_sync_rebase_generation(&f.context, &f.intent)
            .unwrap(),
        Some(3)
    );
    assert!(f
        .db
        .abandon_superseded_plugin_sync_rebase(&f.context, &f.intent, 3)
        .unwrap());
    assert!(!f.db.has_plugin_sync_rebase(&f.context).unwrap());
    let bob =
        f.db.next_plugin_sync_intent(ORIGIN, "bob")
            .unwrap()
            .unwrap();
    assert_eq!((bob.generation, bob.source_generation), (2, 3));
    assert!(!f
        .db
        .validate_plugin_sync_receipt(ORIGIN, "alice", KEY, 7, &f.epoch, &f.pending)
        .unwrap());
    let db = f.db.open(&f.db.automation_path()).unwrap();
    let old_receipt: String = db.query_row("SELECT pending_json FROM plugin_sync_receipts WHERE origin=?1 AND account_id='alice' AND plugin_id=?2", params![ORIGIN, KEY], |row| row.get(0)).unwrap();
    assert_eq!(
        serde_json::from_str::<V1Pending>(&old_receipt).unwrap(),
        f.pending
    );
}
