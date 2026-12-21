//! SQLite half of a reviewed v1 keep-local decision. The coordinator owns
//! the other half (the generation-checked JSON state and fresh Cloud read).
use rusqlite::{params, Connection, OptionalExtension, TransactionBehavior};
use tiktools_cloud_sync::{
    PluginSelection, V1ConflictSourceProof, V1Edit, V1KeepLocalIntent, V1LocalEditContext,
    V1OutboxCandidate, V1Pending,
};

use super::{util::bool_int, DatabaseError, DatabaseManager};

fn invalid() -> DatabaseError {
    DatabaseError::Invalid("invalid sync rebase journal".into())
}

fn payload(
    context: &V1LocalEditContext,
    intent: &V1KeepLocalIntent,
) -> Result<String, DatabaseError> {
    if context.origin != intent.origin()
        || context.account_id != intent.account_id()
        || context.config_generation != intent.config_generation()
        || intent.source_generation() <= 0
        || intent.before_generation() == 0
        || intent.key().is_empty()
    {
        return Err(invalid());
    }
    let pending = intent
        .before()
        .pending
        .as_ref()
        .filter(|pending| pending.conflict)
        .ok_or_else(invalid)?;
    let cloud = intent.cloud();
    let expected = if matches!(pending.edit, V1Edit::Delete) && cloud.is_none() {
        None
    } else {
        Some(V1Pending {
            base_revision: cloud.map(|record| record.revision),
            edit: pending.edit.clone(),
            conflict: false,
        })
    };
    if intent.after().pending != expected
        || intent.after().remote.as_ref() != cloud
        || cloud.is_some_and(|record| record.key != intent.key() || record.revision <= 0)
    {
        return Err(invalid());
    }
    let encoded = serde_json::to_string(intent)?;
    if encoded.len() > 16 * 1024 {
        return Err(invalid());
    }
    Ok(encoded)
}

fn source_receipt(
    db: &Connection,
    context: &V1LocalEditContext,
    intent: &V1KeepLocalIntent,
    epoch: &str,
) -> Result<Option<String>, DatabaseError> {
    let pending = intent.before().pending.as_ref().ok_or_else(invalid)?;
    let (installed, enabled) = match &pending.edit {
        V1Edit::Put(value) if value.plugin_id == intent.key() => (true, Some(value.enabled)),
        V1Edit::Delete => (false, None),
        _ => return Ok(None),
    };
    let stored: Option<String> = db.query_row(
        "SELECT r.pending_json FROM plugin_sync_receipts r JOIN plugin_sync_source_versions s ON s.plugin_id=r.plugin_id
         JOIN behavior_plugins b ON b.id=r.plugin_id WHERE r.origin=?1 AND r.account_id=?2 AND r.plugin_id=?3
         AND r.generation=?4 AND s.generation=r.generation AND r.config_generation=?5 AND r.runtime_epoch=?6
         AND b.installed=?7 AND (?8 IS NULL OR b.enabled=?8)
         AND NOT EXISTS(SELECT 1 FROM plugin_sync_outbox o WHERE o.plugin_id=r.plugin_id)
         AND NOT EXISTS(SELECT 1 FROM plugin_package_mutation_intents p WHERE p.plugin_id=r.plugin_id OR p.plugin_id IS NULL)",
        params![context.origin, context.account_id, intent.key(), intent.source_generation(), context.config_generation.to_string(), epoch,
            bool_int(installed), enabled.map(bool_int)], |row| row.get(0),
    ).optional()?;
    let Some(stored) = stored else {
        return Ok(None);
    };
    let Some(mut saved) = serde_json::from_str::<V1Pending>(&stored).ok() else {
        return Ok(None);
    };
    saved.conflict = true;
    Ok((saved == *pending).then_some(stored))
}

fn valid_proof(intent: &V1KeepLocalIntent, epoch: &str, proof: &V1ConflictSourceProof) -> bool {
    V1ConflictSourceProof::new(intent.source_generation(), epoch.to_owned()).as_ref() == Some(proof)
}

// Check the journal and candidate in the same SQLite snapshot. Callers must
// still hold the protocol admission lease and validate the current session.
fn newer_candidate(
    db: &Connection,
    context: &V1LocalEditContext,
    intent: &V1KeepLocalIntent,
    epoch: &str,
    encoded: &str,
) -> Result<Option<(V1OutboxCandidate, V1ConflictSourceProof)>, DatabaseError> {
    let row: Option<(i64, Option<String>, Option<i64>)> = db.query_row(
        "SELECT o.generation,o.version,o.enabled FROM plugin_sync_rebase_intents j
         JOIN plugin_sync_outbox o ON o.origin=j.origin AND o.account_id=j.account_id AND o.plugin_id=j.plugin_id
         JOIN plugin_sync_source_versions s ON s.plugin_id=o.plugin_id
         JOIN behavior_plugins b ON b.id=o.plugin_id
         WHERE j.origin=?1 AND j.account_id=?2 AND j.plugin_id=?3 AND j.payload_json=?4
         AND o.config_generation=?5 AND o.runtime_epoch=?6 AND o.generation>?7
         AND s.generation=o.generation
         AND b.installed=CASE WHEN o.version IS NULL THEN 0 ELSE 1 END
         AND (o.version IS NULL OR b.enabled=o.enabled)
         AND NOT EXISTS(SELECT 1 FROM plugin_package_mutation_intents p WHERE p.plugin_id=o.plugin_id OR p.plugin_id IS NULL)",
        params![context.origin, context.account_id, intent.key(), encoded,
            context.config_generation.to_string(), epoch, intent.source_generation()],
        |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
    ).optional()?;
    let Some((generation, version, enabled)) = row else {
        return Ok(None);
    };
    let Some(proof) = V1ConflictSourceProof::new(generation, epoch.to_owned()) else {
        return Ok(None);
    };
    let edit = match (version, enabled) {
        (Some(version), Some(enabled @ (0 | 1)))
            if !version.is_empty()
                && version.len() <= 128
                && !version.chars().any(char::is_control) =>
        {
            V1Edit::Put(PluginSelection {
                schema_version: 1,
                plugin_id: intent.key().to_owned(),
                version,
                enabled: enabled == 1,
            })
        }
        (None, None) => V1Edit::Delete,
        _ => return Err(invalid()),
    };
    Ok(Some((
        V1OutboxCandidate {
            key: intent.key().to_owned(),
            edit,
            generation,
        },
        proof,
    )))
}

// Only the global source revision crosses this boundary. In particular, do
// not inspect or disclose which account (if any) made the superseding edit.
fn superseding_generation(
    db: &Connection,
    context: &V1LocalEditContext,
    intent: &V1KeepLocalIntent,
    encoded: &str,
) -> Result<Option<i64>, DatabaseError> {
    Ok(db
        .query_row(
            "SELECT s.generation FROM plugin_sync_rebase_intents j
         JOIN plugin_sync_source_versions s ON s.plugin_id=j.plugin_id
         WHERE j.origin=?1 AND j.account_id=?2 AND j.plugin_id=?3
         AND j.payload_json=?4 AND s.generation>?5
         AND NOT EXISTS(SELECT 1 FROM plugin_package_mutation_intents p WHERE p.plugin_id=j.plugin_id OR p.plugin_id IS NULL)",
            params![
                context.origin,
                context.account_id,
                intent.key(),
                encoded,
                intent.source_generation()
            ],
            |row| row.get(0),
        )
        .optional()?)
}

impl DatabaseManager {
    pub(crate) fn superseded_plugin_sync_rebase_generation(
        &self,
        context: &V1LocalEditContext,
        intent: &V1KeepLocalIntent,
    ) -> Result<Option<i64>, DatabaseError> {
        let encoded = payload(context, intent)?;
        let db = self.open(&self.automation_path())?;
        superseding_generation(&db, context, intent, &encoded)
    }

    /// Clear only the frozen journal, after the coordinator has restored its
    /// exact conflicted state. Never copy another account's source or outbox.
    pub(crate) fn abandon_superseded_plugin_sync_rebase(
        &self,
        context: &V1LocalEditContext,
        intent: &V1KeepLocalIntent,
        generation: i64,
    ) -> Result<bool, DatabaseError> {
        let encoded = payload(context, intent)?;
        let mut db = self.open(&self.automation_path())?;
        crate::db::sqlite::apply_synchronous(&db)?;
        let tx = db.transaction_with_behavior(TransactionBehavior::Immediate)?;
        if superseding_generation(&tx, context, intent, &encoded)? != Some(generation) {
            return Ok(false);
        }
        let removed = tx.execute(
            "DELETE FROM plugin_sync_rebase_intents WHERE origin=?1 AND account_id=?2 AND plugin_id=?3 AND payload_json=?4",
            params![context.origin, context.account_id, intent.key(), encoded],
        )?;
        if removed != 1 {
            return Err(invalid());
        }
        tx.commit()?;
        Ok(true)
    }

    pub(crate) fn newer_plugin_sync_rebase_candidate(
        &self,
        context: &V1LocalEditContext,
        intent: &V1KeepLocalIntent,
        epoch: &str,
    ) -> Result<Option<(V1OutboxCandidate, V1ConflictSourceProof)>, DatabaseError> {
        let encoded = payload(context, intent)?;
        let db = self.open(&self.automation_path())?;
        newer_candidate(&db, context, intent, epoch, &encoded)
    }

    /// Remove only the exact journal after the coordinator has restored the
    /// conflict. A concurrent new candidate invalidates the reviewed proof;
    /// the old receipt and new candidate remain untouched on every path.
    pub(crate) fn abandon_plugin_sync_rebase(
        &self,
        context: &V1LocalEditContext,
        intent: &V1KeepLocalIntent,
        epoch: &str,
        candidate: &V1OutboxCandidate,
        proof: &V1ConflictSourceProof,
    ) -> Result<bool, DatabaseError> {
        let encoded = payload(context, intent)?;
        let mut db = self.open(&self.automation_path())?;
        crate::db::sqlite::apply_synchronous(&db)?;
        let tx = db.transaction_with_behavior(TransactionBehavior::Immediate)?;
        if newer_candidate(&tx, context, intent, epoch, &encoded)?.as_ref()
            != Some(&(candidate.clone(), proof.clone()))
        {
            return Ok(false);
        }
        let removed = tx.execute(
            "DELETE FROM plugin_sync_rebase_intents WHERE origin=?1 AND account_id=?2 AND plugin_id=?3 AND payload_json=?4",
            params![context.origin, context.account_id, intent.key(), encoded],
        )?;
        if removed != 1 {
            return Err(invalid());
        }
        tx.commit()?;
        Ok(true)
    }

    pub(crate) fn has_plugin_sync_rebase(
        &self,
        context: &V1LocalEditContext,
    ) -> Result<bool, DatabaseError> {
        let db = self.open(&self.automation_path())?;
        Ok(db.query_row("SELECT EXISTS(SELECT 1 FROM plugin_sync_rebase_intents WHERE origin=?1 AND account_id=?2)",
            params![context.origin, context.account_id], |row| row.get(0))?)
    }

    pub(crate) fn prepare_plugin_sync_rebase(
        &self,
        context: &V1LocalEditContext,
        intent: &V1KeepLocalIntent,
        epoch: &str,
        proof: &V1ConflictSourceProof,
    ) -> Result<bool, DatabaseError> {
        let encoded = payload(context, intent)?;
        if intent.initial_runtime_epoch() != epoch || !valid_proof(intent, epoch, proof) {
            return Ok(false);
        }
        let mut db = self.open(&self.automation_path())?;
        crate::db::sqlite::apply_synchronous(&db)?;
        let tx = db.transaction_with_behavior(TransactionBehavior::Immediate)?;
        if source_receipt(&tx, context, intent, epoch)?.is_none() {
            return Ok(false);
        }
        let existing: Option<String> = tx.query_row("SELECT payload_json FROM plugin_sync_rebase_intents WHERE origin=?1 AND account_id=?2",
            params![context.origin, context.account_id], |row| row.get(0)).optional()?;
        if let Some(existing) = existing {
            return Ok(existing == encoded);
        }
        let changed = tx.execute("INSERT INTO plugin_sync_rebase_intents(origin,account_id,plugin_id,payload_json) VALUES(?1,?2,?3,?4)",
            params![context.origin, context.account_id, intent.key(), encoded])?;
        if changed != 1 {
            return Err(invalid());
        }
        tx.commit()?;
        Ok(true)
    }

    pub(crate) fn load_plugin_sync_rebase(
        &self,
        context: &V1LocalEditContext,
        key: &str,
    ) -> Result<Option<V1KeepLocalIntent>, DatabaseError> {
        let db = self.open(&self.automation_path())?;
        let saved: Option<(String, String)> = db.query_row("SELECT plugin_id,payload_json FROM plugin_sync_rebase_intents WHERE origin=?1 AND account_id=?2",
            params![context.origin, context.account_id], |row| Ok((row.get(0)?, row.get(1)?))).optional()?;
        let Some((plugin_id, encoded)) = saved else {
            return Ok(None);
        };
        if plugin_id != key || encoded.len() > 16 * 1024 {
            return Err(invalid());
        }
        let intent: V1KeepLocalIntent = serde_json::from_str(&encoded).map_err(|_| invalid())?;
        if payload(context, &intent)? != encoded || intent.key() != key {
            return Err(invalid());
        }
        Ok(Some(intent))
    }

    /// Inspect only this account's exact journal after consent changed.
    /// Returning it does not reauthorize its receipt or any Cloud operation.
    pub(crate) fn load_plugin_sync_rebase_with_previous_consent(
        &self,
        context: &V1LocalEditContext,
        key: &str,
    ) -> Result<Option<V1KeepLocalIntent>, DatabaseError> {
        let db = self.open(&self.automation_path())?;
        let saved: Option<(String, String)> = db.query_row("SELECT plugin_id,payload_json FROM plugin_sync_rebase_intents WHERE origin=?1 AND account_id=?2",
            params![context.origin, context.account_id], |row| Ok((row.get(0)?, row.get(1)?))).optional()?;
        let Some((plugin_id, encoded)) = saved else {
            return Ok(None);
        };
        if plugin_id != key || encoded.len() > 16 * 1024 {
            return Err(invalid());
        }
        let intent: V1KeepLocalIntent = serde_json::from_str(&encoded).map_err(|_| invalid())?;
        if intent.origin() != context.origin
            || intent.account_id() != context.account_id
            || intent.key() != key
            || intent.config_generation() == context.config_generation
        {
            return Err(invalid());
        }
        let previous = V1LocalEditContext {
            origin: context.origin.clone(),
            account_id: context.account_id.clone(),
            config_generation: intent.config_generation(),
        };
        if payload(&previous, &intent)? != encoded {
            return Err(invalid());
        }
        Ok(Some(intent))
    }

    /// Delete just the matching older-consent journal after restoring the
    /// frozen conflict. Receipts, source generations and candidates remain.
    pub(crate) fn abandon_plugin_sync_rebase_with_previous_consent(
        &self,
        context: &V1LocalEditContext,
        intent: &V1KeepLocalIntent,
    ) -> Result<bool, DatabaseError> {
        if context.origin != intent.origin()
            || context.account_id != intent.account_id()
            || context.config_generation == intent.config_generation()
        {
            return Err(invalid());
        }
        let previous = V1LocalEditContext {
            origin: context.origin.clone(),
            account_id: context.account_id.clone(),
            config_generation: intent.config_generation(),
        };
        let encoded = payload(&previous, intent)?;
        let mut db = self.open(&self.automation_path())?;
        crate::db::sqlite::apply_synchronous(&db)?;
        let tx = db.transaction_with_behavior(TransactionBehavior::Immediate)?;
        let removed = tx.execute("DELETE FROM plugin_sync_rebase_intents WHERE origin=?1 AND account_id=?2 AND plugin_id=?3 AND payload_json=?4",
            params![context.origin, context.account_id, intent.key(), encoded])?;
        if removed > 1 {
            return Err(invalid());
        }
        tx.commit()?;
        Ok(removed == 1)
    }

    pub(crate) fn plugin_sync_rebase_source(
        &self,
        context: &V1LocalEditContext,
        intent: &V1KeepLocalIntent,
        epoch: &str,
    ) -> Result<Option<V1ConflictSourceProof>, DatabaseError> {
        let encoded = payload(context, intent)?;
        let db = self.open(&self.automation_path())?;
        let saved: Option<String> = db.query_row("SELECT payload_json FROM plugin_sync_rebase_intents WHERE origin=?1 AND account_id=?2 AND plugin_id=?3",
            params![context.origin, context.account_id, intent.key()], |row| row.get(0)).optional()?;
        if saved.as_deref() != Some(encoded.as_str())
            || source_receipt(&db, context, intent, epoch)?.is_none()
        {
            return Ok(None);
        }
        Ok(V1ConflictSourceProof::new(
            intent.source_generation(),
            epoch.to_owned(),
        ))
    }

    /// After the coordinator has saved the exact frozen JSON result, replace
    /// or remove its receipt and clear the matching journal atomically.
    pub(crate) fn finish_plugin_sync_rebase(
        &self,
        context: &V1LocalEditContext,
        intent: &V1KeepLocalIntent,
        epoch: &str,
        proof: &V1ConflictSourceProof,
    ) -> Result<bool, DatabaseError> {
        let encoded = payload(context, intent)?;
        if !valid_proof(intent, epoch, proof) {
            return Ok(false);
        }
        let mut db = self.open(&self.automation_path())?;
        crate::db::sqlite::apply_synchronous(&db)?;
        let tx = db.transaction_with_behavior(TransactionBehavior::Immediate)?;
        let saved: Option<String> = tx.query_row("SELECT payload_json FROM plugin_sync_rebase_intents WHERE origin=?1 AND account_id=?2 AND plugin_id=?3",
            params![context.origin, context.account_id, intent.key()], |row| row.get(0)).optional()?;
        let Some(previous) = source_receipt(&tx, context, intent, epoch)? else {
            return Ok(false);
        };
        if saved.as_deref() != Some(encoded.as_str()) {
            return Ok(false);
        }
        let changed = if let Some(pending) = &intent.after().pending {
            let next = serde_json::to_string(pending)?;
            tx.execute("UPDATE plugin_sync_receipts SET pending_json=?1 WHERE origin=?2 AND account_id=?3 AND plugin_id=?4 AND pending_json=?5",
                params![next, context.origin, context.account_id, intent.key(), previous])?
        } else {
            tx.execute("DELETE FROM plugin_sync_receipts WHERE origin=?1 AND account_id=?2 AND plugin_id=?3 AND pending_json=?4",
                params![context.origin, context.account_id, intent.key(), previous])?
        };
        if changed != 1 {
            return Err(invalid());
        }
        let removed = tx.execute("DELETE FROM plugin_sync_rebase_intents WHERE origin=?1 AND account_id=?2 AND plugin_id=?3 AND payload_json=?4",
            params![context.origin, context.account_id, intent.key(), encoded])?;
        if removed != 1 {
            return Err(invalid());
        }
        tx.commit()?;
        Ok(true)
    }
}

#[cfg(test)]
mod tests;
