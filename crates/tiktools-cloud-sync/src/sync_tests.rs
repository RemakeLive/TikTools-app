//! Coordinator tests against a mock Cloud speaking the real sync protocol.

mod cutover_lifecycle_tests;
mod cutover_preview_tests;
mod legacy_coordinator_tests;
mod product_conflict_rebase_tests;
mod product_outbox_tests;
mod remote_apply_tests;
mod v1_legacy_guard_tests;
mod v2_product_tests;
mod v2_remote_apply_tests;

use std::{
    collections::{BTreeMap, HashMap, HashSet},
    fs,
    path::PathBuf,
    sync::{Arc, Mutex},
    time::{Duration, SystemTime, UNIX_EPOCH},
};

use tiktools_cloud_auth::{CloudAuth, MemoryTokenStore, TokenStore};
use tokio::io::AsyncWriteExt;
#[path = "../../shared/http_request.rs"]
pub(crate) mod http_request;

use crate::{PluginSelection, ProtocolFenceError, SyncCoordError, SyncCoordinator};

#[derive(Default)]
struct ProductOutboxState {
    entries: BTreeMap<String, crate::V1OutboxCandidate>,
    receipts: BTreeMap<
        String,
        (
            crate::V1LocalEditContext,
            crate::V1OutboxCandidate,
            crate::V1Pending,
        ),
    >,
    source_generations: BTreeMap<String, i64>,
    fail_ack: bool,
    runtime_unconfirmed: bool,
    block_authorization: bool,
    proof_epoch_override: Option<String>,
    rebase: Option<(crate::V1LocalEditContext, crate::V1KeepLocalIntent)>,
    fail_rebase_prepare_after_persist: bool,
    fail_rebase_finish: bool,
    fail_rebase_abandon: bool,
}

#[derive(Clone, Default)]
struct ProductOutbox(Arc<Mutex<ProductOutboxState>>);

/// Simulates the product's synchronous runtime gate; the assertions in
/// `next` and `validate_pending` verify the gate remains held through upload
/// admission but is not retained for the network request.
struct GuardedOutbox {
    inner: ProductOutbox,
    held: Arc<std::sync::atomic::AtomicBool>,
    after_next: Option<Box<dyn FnOnce() + Send>>,
}
impl crate::V1ProductOutbox for GuardedOutbox {
    fn with_runtime_guard(
        &mut self,
        operation: &mut dyn FnMut(&mut dyn crate::V1ProductOutbox) -> Result<(), SyncCoordError>,
    ) -> Result<(), SyncCoordError> {
        use std::sync::atomic::Ordering;
        assert!(!self.held.swap(true, Ordering::SeqCst));
        struct Release(Arc<std::sync::atomic::AtomicBool>);
        impl Drop for Release {
            fn drop(&mut self) {
                self.0.store(false, std::sync::atomic::Ordering::SeqCst);
            }
        }
        let _held = Release(self.held.clone());
        operation(self)
    }
    fn next(
        &mut self,
        context: &crate::V1LocalEditContext,
    ) -> Result<Option<crate::V1OutboxCandidate>, SyncCoordError> {
        assert!(self.held.load(std::sync::atomic::Ordering::SeqCst));
        let candidate = self.inner.next(context)?;
        if candidate.is_some() {
            if let Some(after_next) = self.after_next.take() {
                after_next();
            }
        }
        Ok(candidate)
    }
    fn acknowledge(
        &mut self,
        context: &crate::V1LocalEditContext,
        candidate: &crate::V1OutboxCandidate,
        staged: &crate::V1Pending,
    ) -> Result<bool, SyncCoordError> {
        assert!(self.held.load(std::sync::atomic::Ordering::SeqCst));
        self.inner.acknowledge(context, candidate, staged)
    }
    fn validate_pending(
        &mut self,
        context: &crate::V1LocalEditContext,
        key: &str,
        pending: &crate::V1Pending,
    ) -> Result<bool, SyncCoordError> {
        assert!(self.held.load(std::sync::atomic::Ordering::SeqCst));
        self.inner.validate_pending(context, key, pending)
    }
    fn has_pending_rebase(
        &mut self,
        context: &crate::V1LocalEditContext,
    ) -> Result<bool, SyncCoordError> {
        self.inner.has_pending_rebase(context)
    }
}

impl ProductOutbox {
    /// The saved keep-local intent when `matches` accepts it and its context.
    fn saved_rebase(
        &self,
        matches: impl Fn(&crate::V1LocalEditContext, &crate::V1KeepLocalIntent) -> bool,
    ) -> Option<crate::V1KeepLocalIntent> {
        self.0
            .lock()
            .unwrap()
            .rebase
            .as_ref()
            .filter(|(saved, intent)| matches(saved, intent))
            .map(|(_, intent)| intent.clone())
    }
    fn stage(&self, key: &str, generation: i64, enabled: bool) {
        let candidate = crate::V1OutboxCandidate {
            key: key.into(),
            generation,
            edit: crate::V1Edit::Put(crate::PluginSelection {
                schema_version: 1,
                plugin_id: key.into(),
                version: "1.0.0".into(),
                enabled,
            }),
        };
        let mut state = self.0.lock().unwrap();
        state.source_generations.insert(key.into(), generation);
        state.entries.insert(key.into(), candidate);
    }
}

impl crate::V1ProductOutbox for ProductOutbox {
    fn next(
        &mut self,
        _: &crate::V1LocalEditContext,
    ) -> Result<Option<crate::V1OutboxCandidate>, SyncCoordError> {
        let state = self.0.lock().unwrap();
        if state.runtime_unconfirmed && !state.entries.is_empty() {
            return Err(SyncCoordError::Local(
                "runtime confirmation required".into(),
            ));
        }
        Ok(state.entries.values().next().cloned())
    }

    fn acknowledge(
        &mut self,
        context: &crate::V1LocalEditContext,
        candidate: &crate::V1OutboxCandidate,
        staged: &crate::V1Pending,
    ) -> Result<bool, SyncCoordError> {
        let mut state = self.0.lock().unwrap();
        if state.fail_ack || state.entries.get(&candidate.key) != Some(candidate) {
            return Ok(false);
        }
        state.receipts.insert(
            candidate.key.clone(),
            (context.clone(), candidate.clone(), staged.clone()),
        );
        state.entries.remove(&candidate.key);
        Ok(true)
    }

    fn validate_pending(
        &mut self,
        context: &crate::V1LocalEditContext,
        key: &str,
        pending: &crate::V1Pending,
    ) -> Result<bool, SyncCoordError> {
        let state = self.0.lock().unwrap();
        Ok(!state.block_authorization
            && !state.runtime_unconfirmed
            && state
                .receipts
                .get(key)
                .is_some_and(|(saved_context, receipt, saved_pending)| {
                    saved_context == context
                        && receipt.key == key
                        && receipt.edit == pending.edit
                        && saved_pending == pending
                        && state.source_generations.get(key) == Some(&receipt.generation)
                }))
    }

    fn conflict_source_proof(
        &mut self,
        context: &crate::V1LocalEditContext,
        key: &str,
        pending: &crate::V1Pending,
    ) -> Result<Option<crate::V1ConflictSourceProof>, SyncCoordError> {
        let state = self.0.lock().unwrap();
        if state.runtime_unconfirmed || state.block_authorization || state.entries.contains_key(key)
        {
            return Ok(None);
        }
        Ok(state
            .receipts
            .get(key)
            .and_then(|(saved_context, receipt, saved)| {
                let compatible_conflict = pending.conflict
                    && saved.edit == pending.edit
                    && saved.base_revision == pending.base_revision;
                (saved_context == context
                    && compatible_conflict
                    && state.source_generations.get(key) == Some(&receipt.generation))
                .then(|| {
                    crate::V1ConflictSourceProof::new(
                        receipt.generation,
                        state
                            .proof_epoch_override
                            .clone()
                            .unwrap_or_else(|| "a".repeat(64)),
                    )
                })
                .flatten()
            }))
    }

    fn has_pending_rebase(
        &mut self,
        context: &crate::V1LocalEditContext,
    ) -> Result<bool, SyncCoordError> {
        let state = self.0.lock().unwrap();
        Ok(state.rebase.as_ref().is_some_and(|(saved, _)| {
            saved.origin == context.origin && saved.account_id == context.account_id
        }))
    }

    fn prepare_rebase(
        &mut self,
        context: &crate::V1LocalEditContext,
        intent: &crate::V1KeepLocalIntent,
        proof: &crate::V1ConflictSourceProof,
    ) -> Result<bool, SyncCoordError> {
        let pending = intent.before().pending.as_ref().unwrap();
        if self
            .conflict_source_proof(context, intent.key(), pending)?
            .as_ref()
            != Some(proof)
        {
            return Ok(false);
        }
        let mut state = self.0.lock().unwrap();
        if state.rebase.is_some() {
            return Ok(false);
        }
        state.rebase = Some((context.clone(), intent.clone()));
        if state.fail_rebase_prepare_after_persist {
            return Err(SyncCoordError::Local(
                "simulated lost prepare outcome".into(),
            ));
        }
        Ok(true)
    }

    fn load_rebase(
        &mut self,
        context: &crate::V1LocalEditContext,
        key: &str,
    ) -> Result<Option<crate::V1KeepLocalIntent>, SyncCoordError> {
        Ok(self.saved_rebase(|saved, intent| saved == context && intent.key() == key))
    }

    fn load_rebase_with_previous_consent(
        &mut self,
        context: &crate::V1LocalEditContext,
        key: &str,
    ) -> Result<Option<crate::V1KeepLocalIntent>, SyncCoordError> {
        Ok(self.saved_rebase(|saved, intent| {
            saved.origin == context.origin
                && saved.account_id == context.account_id
                && saved.config_generation != context.config_generation
                && intent.key() == key
        }))
    }

    fn abandon_rebase_with_previous_consent(
        &mut self,
        context: &crate::V1LocalEditContext,
        intent: &crate::V1KeepLocalIntent,
    ) -> Result<bool, SyncCoordError> {
        let mut state = self.0.lock().unwrap();
        if state.fail_rebase_abandon
            || !state.rebase.as_ref().is_some_and(|(saved, old)| {
                saved.origin == context.origin
                    && saved.account_id == context.account_id
                    && saved.config_generation != context.config_generation
                    && old == intent
            })
        {
            return Ok(false);
        }
        state.rebase = None;
        Ok(true)
    }

    fn rebase_source_proof(
        &mut self,
        context: &crate::V1LocalEditContext,
        intent: &crate::V1KeepLocalIntent,
    ) -> Result<Option<crate::V1ConflictSourceProof>, SyncCoordError> {
        let state = self.0.lock().unwrap();
        if state.runtime_unconfirmed
            || state.rebase.as_ref() != Some(&(context.clone(), intent.clone()))
            || state.entries.contains_key(intent.key())
            || state.source_generations.get(intent.key()) != Some(&intent.source_generation())
        {
            return Ok(None);
        }
        let Some((saved_context, candidate, saved)) = state.receipts.get(intent.key()) else {
            return Ok(None);
        };
        let mut original = saved.clone();
        original.conflict = true;
        let matches_before = intent.before().pending.as_ref() == Some(&original);
        let matches_after = intent.after().pending.as_ref() == Some(saved);
        if saved_context != context
            || candidate.generation != intent.source_generation()
            || !(matches_before || matches_after)
        {
            return Ok(None);
        }
        Ok(crate::V1ConflictSourceProof::new(
            candidate.generation,
            state
                .proof_epoch_override
                .clone()
                .unwrap_or_else(|| "a".repeat(64)),
        ))
    }

    fn finish_rebase(
        &mut self,
        context: &crate::V1LocalEditContext,
        intent: &crate::V1KeepLocalIntent,
        proof: &crate::V1ConflictSourceProof,
    ) -> Result<bool, SyncCoordError> {
        if self.rebase_source_proof(context, intent)?.as_ref() != Some(proof) {
            return Ok(false);
        }
        let mut state = self.0.lock().unwrap();
        if state.fail_rebase_finish {
            return Ok(false);
        }
        if let Some(pending) = intent.after().pending.as_ref() {
            state.receipts.get_mut(intent.key()).unwrap().2 = pending.clone();
        } else {
            state.receipts.remove(intent.key());
        }
        state.rebase = None;
        Ok(true)
    }

    fn newer_rebase_candidate(
        &mut self,
        context: &crate::V1LocalEditContext,
        intent: &crate::V1KeepLocalIntent,
    ) -> Result<Option<(crate::V1OutboxCandidate, crate::V1ConflictSourceProof)>, SyncCoordError>
    {
        let state = self.0.lock().unwrap();
        if state.runtime_unconfirmed
            || state.block_authorization
            || state.rebase.as_ref() != Some(&(context.clone(), intent.clone()))
        {
            return Ok(None);
        }
        let Some(candidate) = state.entries.get(intent.key()) else {
            return Ok(None);
        };
        if candidate.generation <= intent.source_generation()
            || state.source_generations.get(intent.key()) != Some(&candidate.generation)
        {
            return Ok(None);
        }
        let proof = crate::V1ConflictSourceProof::new(
            candidate.generation,
            state
                .proof_epoch_override
                .clone()
                .unwrap_or_else(|| "a".repeat(64)),
        );
        Ok(proof.map(|proof| (candidate.clone(), proof)))
    }

    fn abandon_rebase(
        &mut self,
        context: &crate::V1LocalEditContext,
        intent: &crate::V1KeepLocalIntent,
        candidate: &crate::V1OutboxCandidate,
        proof: &crate::V1ConflictSourceProof,
    ) -> Result<bool, SyncCoordError> {
        if self.newer_rebase_candidate(context, intent)?.as_ref()
            != Some(&(candidate.clone(), proof.clone()))
        {
            return Ok(false);
        }
        let mut state = self.0.lock().unwrap();
        if state.fail_rebase_abandon {
            return Ok(false);
        }
        state.rebase = None;
        Ok(true)
    }

    fn superseded_rebase_generation(
        &mut self,
        context: &crate::V1LocalEditContext,
        intent: &crate::V1KeepLocalIntent,
    ) -> Result<Option<i64>, SyncCoordError> {
        let state = self.0.lock().unwrap();
        if state.rebase.as_ref() != Some(&(context.clone(), intent.clone())) {
            return Ok(None);
        }
        Ok(state
            .source_generations
            .get(intent.key())
            .copied()
            .filter(|generation| *generation > intent.source_generation()))
    }

    fn abandon_superseded_rebase(
        &mut self,
        context: &crate::V1LocalEditContext,
        intent: &crate::V1KeepLocalIntent,
        generation: i64,
    ) -> Result<bool, SyncCoordError> {
        let mut state = self.0.lock().unwrap();
        if state.fail_rebase_abandon
            || state.rebase.as_ref() != Some(&(context.clone(), intent.clone()))
            || generation <= intent.source_generation()
            || state.source_generations.get(intent.key()) != Some(&generation)
        {
            return Ok(false);
        }
        state.rebase = None;
        Ok(true)
    }
}

async fn prepare_product_conflict(
    sync: &SyncCoordinator,
    mock: &MockSync,
    outbox: &mut ProductOutbox,
) {
    sync.with_v1_local_edit(|_| outbox.stage("acme.one", 1, true))
        .unwrap();
    outbox.0.lock().unwrap().block_authorization = true;
    assert!(matches!(
        sync.sync_now_with_outbox(outbox).await,
        Err(SyncCoordError::Local(_))
    ));
    seed_disabled_acme_one(mock);
    outbox.0.lock().unwrap().block_authorization = false;
    assert_eq!(
        sync.sync_now_with_outbox(outbox).await.unwrap().conflicts,
        vec!["acme.one"]
    );
}

/// Reviews the `acme.one` conflict and starts keep-local while the outbox is
/// set to fail at the finish step, leaving an interrupted keep-local journal.
async fn interrupt_keep_local(sync: &SyncCoordinator, outbox: &mut ProductOutbox) {
    let review = sync
        .review_product_conflict("acme.one", outbox)
        .await
        .unwrap();
    outbox.0.lock().unwrap().fail_rebase_finish = true;
    assert!(sync
        .keep_local_product_conflict(&review, outbox)
        .await
        .is_err());
}

/// Starts `sync_now` and returns once the server has committed the write but
/// not yet answered, so the test can change local state before releasing it
/// with `mock.held_write.release.notify_one()`.
async fn hold_write(
    mock: &MockSync,
    sync: &SyncCoordinator,
) -> tokio::task::JoinHandle<Result<crate::SyncOutcome, SyncCoordError>> {
    mock.held_write
        .armed
        .store(true, std::sync::atomic::Ordering::SeqCst);
    let run = {
        let sync = sync.clone();
        tokio::spawn(async move { sync.sync_now().await })
    };
    tokio::time::timeout(
        Duration::from_secs(10),
        mock.held_write.committed.notified(),
    )
    .await
    .unwrap();
    run
}

/// Every "take the cloud copy" choice must fail locally, leave the stored
/// state exactly as `before`, keep the key uncertain and keep sync blocked.
async fn assert_take_cloud_refused(
    sync: &SyncCoordinator,
    review: &crate::V1UncertainReview,
    store: &cloud_client::StateStore,
    before: &cloud_client::StateSnapshot,
) {
    for choice in [
        crate::V1RecoveryChoice::TakeCloudIfUnchanged,
        crate::V1RecoveryChoice::TakeCloudIncludingNewer,
    ] {
        assert!(matches!(
            sync.resolve_uncertain_v1(review, choice).await,
            Err(SyncCoordError::Local(_))
        ));
        let after = store.load().unwrap().unwrap();
        assert_eq!(after.generation, before.generation);
        assert_eq!(after.state, before.state);
        assert_eq!(
            sync.uncertain_v1_keys().await.unwrap(),
            vec!["acme.recovery"]
        );
    }
    assert!(matches!(
        sync.sync_now().await,
        Err(SyncCoordError::Protocol(
            crate::ProtocolFenceError::UncertainV1
        ))
    ));
}

/// Pushes the pending product edit and expects the cloud copy of `acme.one` to
/// end up disabled, then stops the mock.
async fn assert_pushed_disabled_and_stop(
    sync: &SyncCoordinator,
    outbox: &mut ProductOutbox,
    mock: MockSync,
) {
    assert_eq!(sync.sync_now_with_outbox(outbox).await.unwrap().pushed, 1);
    assert_eq!(
        mock.inner.lock().unwrap().records["acme.one"]
            .value
            .as_ref()
            .unwrap()["enabled"],
        false
    );
    mock.stop();
}

/// The `a-sync` workspace holds a conflicted pending `acme.plugin` selection,
/// which cannot be prepared for push.
fn assert_selection_conflict_blocks_push(dir: &TempDir, mock: &MockSync) {
    let workspace = crate::WorkspaceCoordinator::open(
        dir.join("a-sync"),
        mock.origin.clone(),
        "cutover-user".into(),
    )
    .unwrap();
    let mut state = workspace.snapshot().unwrap().state;
    let key = cloud_client::WorkspaceKey::new("plugin-selections", "acme.plugin").unwrap();
    assert_eq!(
        state.entry(&key).unwrap().pending.as_ref().unwrap().status,
        cloud_client::WorkspacePendingStatus::Conflict
    );
    assert!(state.prepare_push(&key).is_err());
}

/// Prepares a product conflict, then keeps the local copy with the rebase
/// finish failing: the review goes stale and the rebase is left half done.
async fn interrupt_keep_local_rebase(
    sync: &SyncCoordinator,
    mock: &MockSync,
    outbox: &mut ProductOutbox,
) {
    prepare_product_conflict(sync, mock, outbox).await;
    let review = sync
        .review_product_conflict("acme.one", outbox)
        .await
        .unwrap();
    outbox.0.lock().unwrap().fail_rebase_finish = true;
    assert!(matches!(
        sync.keep_local_product_conflict(&review, outbox).await,
        Err(SyncCoordError::StaleReview)
    ));
}

/// The `v1-product-outbox-*` marker file next to the sync config.
fn product_outbox_marker(sync: &SyncCoordinator) -> PathBuf {
    fs::read_dir(sync.config_path.parent().unwrap())
        .unwrap()
        .map(|entry| entry.unwrap().path())
        .find(|path| {
            path.file_name()
                .unwrap()
                .to_string_lossy()
                .starts_with("v1-product-outbox-")
        })
        .unwrap()
}

/// Records `acme.recovery` 1.0.0 locally and aborts its write while the mock
/// holds it, so the outcome of the write is uncertain.
async fn lose_first_write_of_recovery(mock: &MockSync, sync: &SyncCoordinator) {
    sync.record_local_change("acme.recovery", "1.0.0", false)
        .unwrap();
    let run = hold_write(mock, sync).await;
    run.abort();
    assert!(run.await.unwrap_err().is_cancelled());
    mock.held_write.release.notify_one();
}

/// The v1 (legacy) local state `user-a` has against the mock's origin.
fn legacy_state(sync: &SyncCoordinator, mock: &MockSync) -> cloud_client::StateSnapshot {
    sync.protocol
        .legacy_snapshot(&mock.origin, "user-a")
        .unwrap()
        .unwrap()
}

/// The v1 local state still equals `before` (same generation and entries).
fn assert_legacy_state_unchanged(
    sync: &SyncCoordinator,
    mock: &MockSync,
    before: &cloud_client::StateSnapshot,
) {
    let after = legacy_state(sync, mock);
    assert_eq!(before.generation, after.generation);
    assert_eq!(before.state, after.state);
}

/// The cloud already holds `acme.one` at revision 1, disabled.
fn seed_disabled_acme_one(mock: &MockSync) {
    let mut server = mock.inner.lock().unwrap();
    server.cursor = 1;
    server.records.insert("acme.one".into(), Stored {
        revision: 1, deleted: false,
        value: Some(serde_json::json!({"schemaVersion":1,"pluginId":"acme.one","version":"1.0.0","enabled":false})),
    });
}

/// Arms the mock to hold the next pull and starts a sync with `outbox` that
/// stops inside it. Returns the running sync.
async fn start_held_outbox_pull(
    sync: &SyncCoordinator,
    mock: &MockSync,
    outbox: &ProductOutbox,
) -> tokio::task::JoinHandle<Result<crate::SyncOutcome, SyncCoordError>> {
    mock.held_pull
        .armed
        .store(true, std::sync::atomic::Ordering::SeqCst);
    let running = {
        let sync = sync.clone();
        let mut outbox = outbox.clone();
        tokio::spawn(async move { sync.sync_now_with_outbox(&mut outbox).await })
    };
    tokio::time::timeout(Duration::from_secs(10), mock.held_pull.started.notified())
        .await
        .unwrap();
    running
}

/// Records a local change to `acme.held`, arms the mock to hold the next pull
/// and starts a sync that stops inside it. Returns the running sync.
async fn start_held_pull(
    sync: &SyncCoordinator,
    mock: &MockSync,
) -> tokio::task::JoinHandle<Result<crate::SyncOutcome, SyncCoordError>> {
    sync.record_local_change("acme.held", "1.0.0", true)
        .unwrap();
    mock.held_pull
        .armed
        .store(true, std::sync::atomic::Ordering::SeqCst);
    let running = {
        let sync = sync.clone();
        tokio::spawn(async move { sync.sync_now().await })
    };
    tokio::time::timeout(Duration::from_secs(10), mock.held_pull.started.notified())
        .await
        .unwrap();
    running
}

/// Holds the next export response: arms the gate, starts `operation` and returns
/// once the server has the request, so the test can change state while it waits.
/// Release it with `mock.held_export.release.notify_one()`.
async fn hold_export<T: Send + 'static>(
    mock: &MockSync,
    operation: impl std::future::Future<Output = T> + Send + 'static,
) -> tokio::task::JoinHandle<T> {
    mock.held_export
        .armed
        .store(true, std::sync::atomic::Ordering::SeqCst);
    let running = tokio::spawn(operation);
    tokio::time::timeout(Duration::from_secs(10), mock.held_export.started.notified())
        .await
        .unwrap();
    running
}

/// Records two different plugin changes from two coordinators at the same
/// instant, so the tests can observe which writes the protocol fence admits.
fn record_concurrently(sync_a: SyncCoordinator, sync_b: SyncCoordinator) {
    let barrier = Arc::new(std::sync::Barrier::new(3));
    let left = {
        let barrier = barrier.clone();
        std::thread::spawn(move || {
            barrier.wait();
            sync_a.record_local_change("acme.first", "1.0.0", true)
        })
    };
    let right = {
        let barrier = barrier.clone();
        std::thread::spawn(move || {
            barrier.wait();
            sync_b.record_local_change("acme.second", "2.0.0", false)
        })
    };
    barrier.wait();
    assert!(left.join().unwrap().unwrap());
    assert!(right.join().unwrap().unwrap());
}

struct Stored {
    revision: i64,
    deleted: bool,
    value: Option<serde_json::Value>,
}

struct MockInner {
    account_id: String,
    tokens: HashSet<String>,
    codes: HashSet<String>,
    records: BTreeMap<String, Stored>,
    cursor: i64,
    expire_once: bool,
    fail_sync: bool,
    pull_requests: usize,
    rebuild_requests: usize,
    page_size: Option<usize>,
    v2_put_requests: usize,
    v2_put_status: Option<u16>,
    v2_write_epoch: String,
    v2_epoch_required: Option<bool>,
    v2_epoch_status: Option<u16>,
    v2_require_requests: usize,
    v2_received_epochs: Vec<Option<String>>,
    v2_record_get_requests: usize,
    v2_read_record: Option<serde_json::Value>,
}

struct MockSync {
    origin: String,
    task: tokio::task::JoinHandle<()>,
    held_write: Arc<HeldWrite>,
    held_v2_write: Arc<HeldWrite>,
    held_v2_before_route: Arc<HeldExport>,
    held_v2_epoch: Arc<HeldExport>,
    held_v2_barrier: Arc<HeldExport>,
    held_export: Arc<HeldExport>,
    held_pull: Arc<HeldExport>,
    inner: Arc<Mutex<MockInner>>,
}

#[derive(Default)]
struct HeldExport {
    armed: std::sync::atomic::AtomicBool,
    started: tokio::sync::Notify,
    release: tokio::sync::Notify,
}

#[derive(Default)]
struct HeldWrite {
    armed: std::sync::atomic::AtomicBool,
    skip: std::sync::atomic::AtomicUsize,
    committed: tokio::sync::Notify,
    release: tokio::sync::Notify,
}

impl MockSync {
    async fn start(account_id: &str) -> Self {
        Self::start_seeded(account_id, 0, HashSet::new()).await
    }

    async fn start_on(account_id: &str, port: u16) -> Self {
        Self::start_seeded(account_id, port, HashSet::new()).await
    }

    async fn start_seeded(account_id: &str, port: u16, tokens: HashSet<String>) -> Self {
        tiktools_tls::ensure_default_crypto_provider();
        let listener = tokio::net::TcpListener::bind(format!("127.0.0.1:{port}"))
            .await
            .unwrap();
        let origin = format!("http://{}", listener.local_addr().unwrap());
        let inner = Arc::new(Mutex::new(MockInner {
            account_id: account_id.to_owned(),
            tokens,
            codes: HashSet::new(),
            records: BTreeMap::new(),
            cursor: 0,
            expire_once: false,
            fail_sync: false,
            pull_requests: 0,
            rebuild_requests: 0,
            page_size: None,
            v2_put_requests: 0,
            v2_put_status: None,
            v2_write_epoch: "7".into(),
            v2_epoch_required: Some(true),
            v2_epoch_status: None,
            v2_require_requests: 0,
            v2_received_epochs: Vec::new(),
            v2_record_get_requests: 0,
            v2_read_record: None,
        }));
        let held_write = Arc::new(HeldWrite::default());
        let held_v2_write = Arc::new(HeldWrite::default());
        let held_v2_before_route = Arc::new(HeldExport::default());
        let held_v2_epoch = Arc::new(HeldExport::default());
        let held_v2_barrier = Arc::new(HeldExport::default());
        let held_export = Arc::new(HeldExport::default());
        let held_pull = Arc::new(HeldExport::default());
        let task = tokio::spawn({
            let inner = inner.clone();
            let held_write = held_write.clone();
            let held_v2_write = held_v2_write.clone();
            let held_v2_before_route = held_v2_before_route.clone();
            let held_v2_epoch = held_v2_epoch.clone();
            let held_v2_barrier = held_v2_barrier.clone();
            let held_export = held_export.clone();
            let held_pull = held_pull.clone();
            async move {
                loop {
                    let Ok((mut socket, _)) = listener.accept().await else {
                        break;
                    };
                    let inner = inner.clone();
                    let held_write = held_write.clone();
                    let held_v2_write = held_v2_write.clone();
                    let held_v2_before_route = held_v2_before_route.clone();
                    let held_v2_epoch = held_v2_epoch.clone();
                    let held_v2_barrier = held_v2_barrier.clone();
                    let held_export = held_export.clone();
                    let held_pull = held_pull.clone();
                    tokio::spawn(async move {
                        let request = http_request::read_request(&mut socket)
                            .await
                            .expect("complete fixture request");
                        let (method, path, query, headers, body) = request.parts();
                        if method == "PUT"
                            && path.starts_with("/api/v2/sync/collections/")
                            && held_v2_before_route
                                .armed
                                .swap(false, std::sync::atomic::Ordering::SeqCst)
                        {
                            held_v2_before_route.started.notify_one();
                            held_v2_before_route.release.notified().await;
                        }
                        let (status, payload) = route(method, path, query, headers, body, &inner);
                        if method == "POST"
                            && path == "/api/v2/sync/write-barrier"
                            && held_v2_barrier
                                .armed
                                .swap(false, std::sync::atomic::Ordering::SeqCst)
                        {
                            held_v2_barrier.started.notify_one();
                            held_v2_barrier.release.notified().await;
                        }
                        if method == "GET"
                            && path == "/api/v2/sync/write-epoch"
                            && held_v2_epoch
                                .armed
                                .swap(false, std::sync::atomic::Ordering::SeqCst)
                        {
                            held_v2_epoch.started.notify_one();
                            held_v2_epoch.release.notified().await;
                        }
                        if method == "GET"
                            && path == "/api/v1/native/sync/export"
                            && held_export
                                .armed
                                .swap(false, std::sync::atomic::Ordering::SeqCst)
                        {
                            held_export.started.notify_one();
                            held_export.release.notified().await;
                        }
                        if method == "GET"
                            && path == "/api/v1/native/sync/changes"
                            && held_pull
                                .armed
                                .swap(false, std::sync::atomic::Ordering::SeqCst)
                        {
                            held_pull.started.notify_one();
                            held_pull.release.notified().await;
                        }
                        if method == "PUT"
                            && path
                                .starts_with("/api/v1/native/sync/collections/plugin-selections/")
                            && status.starts_with("200 ")
                            && held_write.armed.load(std::sync::atomic::Ordering::SeqCst)
                        {
                            if held_write.skip.load(std::sync::atomic::Ordering::SeqCst) > 0 {
                                held_write
                                    .skip
                                    .fetch_sub(1, std::sync::atomic::Ordering::SeqCst);
                            } else if held_write
                                .armed
                                .swap(false, std::sync::atomic::Ordering::SeqCst)
                            {
                                held_write.committed.notify_one();
                                held_write.release.notified().await;
                            }
                        }
                        if method == "PUT"
                            && path.starts_with("/api/v2/sync/collections/")
                            && held_v2_write
                                .armed
                                .swap(false, std::sync::atomic::Ordering::SeqCst)
                        {
                            // The complete response is ready but has not
                            // reached the dispatcher yet.
                            held_v2_write.committed.notify_one();
                            held_v2_write.release.notified().await;
                        }
                        let head = format!(
                            "HTTP/1.1 {status}\r\ncontent-type: application/json\r\ncontent-length: {}\r\nconnection: close\r\n\r\n",
                            payload.len()
                        );
                        let _ = socket.write_all(head.as_bytes()).await;
                        let _ = socket.write_all(payload.as_bytes()).await;
                    });
                }
            }
        });
        Self {
            origin,
            task,
            held_write,
            held_v2_write,
            held_v2_before_route,
            held_v2_epoch,
            held_v2_barrier,
            held_export,
            held_pull,
            inner,
        }
    }

    fn stop(self) {
        self.task.abort();
    }
}

fn json(status: u16, value: serde_json::Value) -> (String, String) {
    (
        format!("{status} {}", reason(status)),
        serde_json::to_string(&value).unwrap(),
    )
}

fn reason(status: u16) -> &'static str {
    match status {
        200 => "OK",
        204 => "No Content",
        400 => "Bad Request",
        401 => "Unauthorized",
        404 => "Not Found",
        409 => "Conflict",
        410 => "Gone",
        500 => "Internal Server Error",
        _ => "Error",
    }
}

/// The wire form of a stored `plugin-selections` record.
fn selection_record(key: &str, record: &Stored) -> serde_json::Value {
    serde_json::json!({
        "collection": "plugin-selections",
        "key": key,
        "revision": record.revision,
        "deleted": record.deleted,
        "value": record.value,
    })
}

fn route(
    method: &str,
    path: &str,
    query: &str,
    headers: &HashMap<String, String>,
    body: &str,
    state: &Arc<Mutex<MockInner>>,
) -> (String, String) {
    let bearer = headers
        .get("authorization")
        .and_then(|v| v.strip_prefix("Bearer "))
        .unwrap_or_default()
        .to_owned();
    let mut state = state.lock().unwrap();
    // Test hooks never need auth.
    if (method, path) == ("POST", "/test/expire-cursor") {
        // One-shot: the next stale-cursor poll gets 410, then the server
        // behaves again, mirroring real retention expiry.
        state.expire_once = true;
        return ("200 OK".to_owned(), String::new());
    }
    if (method, path) == ("GET", "/test/export-tokens") {
        let tokens: Vec<&String> = state.tokens.iter().collect();
        return json(200, serde_json::json!({"tokens": tokens}));
    }
    if (method, path) == ("POST", "/test/fail-sync") {
        state.fail_sync = true;
        return ("200 OK".to_owned(), String::new());
    }
    if (method, path) == ("POST", "/test/recover") {
        state.expire_once = false;
        state.fail_sync = false;
        return ("200 OK".to_owned(), String::new());
    }
    if (method, path) == ("POST", "/api/v1/native/handoff/redeem") {
        let value: serde_json::Value = serde_json::from_str(body).unwrap_or_default();
        let code = value
            .get("code")
            .and_then(|c| c.as_str())
            .unwrap_or_default();
        if code.is_empty() || !state.codes.insert(code.to_owned()) {
            return json(400, serde_json::json!({"error": "bad or reused code"}));
        }
        if value
            .get("codeVerifier")
            .and_then(|v| v.as_str())
            .unwrap_or_default()
            .is_empty()
        {
            return json(400, serde_json::json!({"error": "missing verifier"}));
        }
        let token = format!("token-{code}");
        state.tokens.insert(token.clone());
        return json(
            200,
            serde_json::json!({"sessionToken": token, "expiresAt": 9_999_999_999_u64}),
        );
    }
    if !state.tokens.contains(&bearer) {
        return json(401, serde_json::json!({"error": "unauthorized"}));
    }
    if state.fail_sync && path.starts_with("/api/v1/native/sync") {
        return json(500, serde_json::json!({"error": "boom"}));
    }
    match (method, path) {
        ("GET", "/api/v1/native/me") => json(
            200,
            serde_json::json!({"id": state.account_id, "email": "user@example.com"}),
        ),
        ("GET", "/api/v2/sync/changes") => {
            let cursor = query
                .split('&')
                .find_map(|p| p.strip_prefix("cursor="))
                .and_then(|n| n.parse::<i64>().ok())
                .unwrap_or(-1);
            if cursor < 0 {
                return json(400, serde_json::json!({}));
            }
            json(
                200,
                serde_json::json!({"changes": [], "cursor": cursor, "has_more": false}),
            )
        }
        ("GET", "/api/v2/sync/write-epoch") => {
            if let Some(status) = state.v2_epoch_status {
                return json(status, serde_json::json!({}));
            }
            let mut value = serde_json::json!({"writeEpoch": state.v2_write_epoch});
            if let Some(required) = state.v2_epoch_required {
                value["epochRequired"] = required.into();
            }
            json(200, value)
        }
        ("POST", "/api/v2/sync/write-barrier") => {
            let Some(next) = state
                .v2_write_epoch
                .parse::<i64>()
                .ok()
                .and_then(|v| v.checked_add(1))
            else {
                return json(503, serde_json::json!({}));
            };
            state.v2_write_epoch = next.to_string();
            json(200, serde_json::json!({"writeEpoch": state.v2_write_epoch}))
        }
        ("POST", "/api/v2/sync/require-write-epoch") => {
            state.v2_require_requests += 1;
            let Some(next) = state
                .v2_write_epoch
                .parse::<i64>()
                .ok()
                .and_then(|v| v.checked_add(1))
            else {
                return json(503, serde_json::json!({}));
            };
            state.v2_write_epoch = next.to_string();
            state.v2_epoch_required = Some(true);
            json(
                200,
                serde_json::json!({"writeEpoch": state.v2_write_epoch, "epochRequired": true}),
            )
        }
        ("GET", path) if path.starts_with("/api/v2/sync/collections/") => {
            state.v2_record_get_requests += 1;
            match &state.v2_read_record {
                Some(record) => json(200, record.clone()),
                None => json(404, serde_json::json!({})),
            }
        }
        ("PUT", path) if path.starts_with("/api/v2/sync/collections/") => {
            state.v2_put_requests += 1;
            state
                .v2_received_epochs
                .push(headers.get("x-workspace-write-epoch").cloned());
            match state.v2_put_status {
                Some(200) => {
                    let suffix = path.strip_prefix("/api/v2/sync/collections/").unwrap();
                    let (collection, key) = suffix.split_once('/').unwrap();
                    let value: serde_json::Value = serde_json::from_str(body).unwrap();
                    json(
                        200,
                        serde_json::json!({"collection": collection, "key": key, "revision": 1, "deleted": false, "value": value}),
                    )
                }
                Some(status) => json(status, serde_json::json!({})),
                None => json(500, serde_json::json!({})),
            }
        }
        ("GET", "/api/v1/native/sync/changes") => {
            state.pull_requests += 1;
            let cursor: i64 = query
                .split('&')
                .find_map(|p| p.strip_prefix("cursor="))
                .and_then(|n| n.parse().ok())
                .unwrap_or(-1);
            if cursor < 0 {
                return json(400, serde_json::json!({"error": "bad cursor"}));
            }
            if state.expire_once && cursor < state.cursor {
                state.expire_once = false;
                return ("410 Gone".to_owned(), String::new());
            }
            let mut changes: Vec<(i64, String, Stored)> = state
                .records
                .iter()
                .filter(|(_, r)| r.revision > cursor)
                .map(|(k, r)| {
                    (
                        r.revision,
                        k.clone(),
                        Stored {
                            revision: r.revision,
                            deleted: r.deleted,
                            value: r.value.clone(),
                        },
                    )
                })
                .collect();
            changes.sort_by_key(|(rev, _, _)| *rev);
            let limit = state.page_size.unwrap_or(usize::MAX);
            let more = changes.len() > limit;
            let next_cursor = if more {
                changes
                    .get(limit.saturating_sub(1))
                    .map(|change| change.0)
                    .unwrap_or(cursor)
            } else {
                state.cursor
            };
            let payload: Vec<serde_json::Value> = changes
                .into_iter()
                .take(limit)
                .map(|(_, key, r)| selection_record(&key, &r))
                .collect();
            json(
                200,
                // NOTE: the engine's Page struct uses snake_case with no
                // rename_all; only this endpoint speaks snake_case.
                serde_json::json!({"changes": payload, "cursor": next_cursor, "has_more": more}),
            )
        }
        ("GET", "/api/v1/native/sync/head") => {
            state.rebuild_requests += 1;
            json(200, serde_json::json!({"cursor": state.cursor}))
        }
        ("GET", "/api/v1/native/sync/export") => {
            let records: Vec<_> = state
                .records
                .iter()
                .map(|(key, record)| {
                    serde_json::json!({
                        "collection": "plugin-selections", "key": key,
                        "revision": record.revision, "deleted": record.deleted,
                        "value": record.value,
                    })
                })
                .collect();
            json(
                200,
                serde_json::json!({"schemaVersion": 1, "cursor": state.cursor, "records": records}),
            )
        }
        ("GET", "/api/v1/native/sync/collections/plugin-selections") => {
            let after = query
                .split('&')
                .find_map(|p| p.strip_prefix("after="))
                .unwrap_or_default();
            let mut keys: Vec<&String> = state
                .records
                .keys()
                .filter(|k| k.as_str() > after)
                .collect();
            keys.sort();
            let page: Vec<&String> = keys.into_iter().take(2).collect();
            let next_after = if page.len() == 2 && state.records.keys().any(|k| k > page[1]) {
                Some(page[1].clone())
            } else {
                None
            };
            let records: Vec<serde_json::Value> = page
                .iter()
                .map(|key| {
                    let r = &state.records[*key];
                    selection_record(key, r)
                })
                .collect();
            json(
                200,
                serde_json::json!({"records": records, "nextAfter": next_after}),
            )
        }
        _ if path.starts_with("/api/v1/native/sync/collections/plugin-selections/") => {
            let key = path
                .strip_prefix("/api/v1/native/sync/collections/plugin-selections/")
                .unwrap_or_default()
                .to_owned();
            if key.is_empty() {
                return json(400, serde_json::json!({"error": "missing key"}));
            }
            let if_match = headers
                .get("if-match")
                .map(|v| v.trim_matches('"').to_owned());
            let if_none = headers.get("if-none-match").cloned();
            let current = state.records.get(&key).map(|r| r.revision);
            let matches = |want: &Option<String>| {
                want.as_ref()
                    .and_then(|w| w.parse::<i64>().ok())
                    .zip(current)
                    .is_some_and(|(w, rev)| w == rev)
            };
            // Preconditions mirror the sync wire contract: If-Match must name
            // the current revision, If-None-Match forbids an existing record.
            if method == "PUT" {
                let conflict = match (&current, &if_match, &if_none) {
                    (Some(_), _, Some(_)) => true,
                    (Some(_), Some(_), _) => !matches(&if_match),
                    (None, Some(_), _) => true,
                    _ => false,
                };
                if conflict {
                    return json(409, serde_json::json!({"error": "revision mismatch"}));
                }
                let value: serde_json::Value = serde_json::from_str(body).unwrap_or_default();
                if value.get("pluginId").and_then(|v| v.as_str()) != Some(key.as_str()) {
                    return json(400, serde_json::json!({"error": "key mismatch"}));
                }
                state.cursor += 1;
                let revision = state.cursor;
                state.records.insert(
                    key.clone(),
                    Stored {
                        revision,
                        deleted: false,
                        value: Some(value),
                    },
                );
                return json(
                    200,
                    serde_json::json!({
                        "collection": "plugin-selections",
                        "key": key,
                        "revision": revision,
                        "deleted": false,
                        "value": state.records[&key].value,
                    }),
                );
            }
            if method == "DELETE" {
                let conflict = match (&current, &if_match) {
                    (Some(_), Some(_)) => !matches(&if_match),
                    (None, Some(_)) => true,
                    _ => false,
                };
                if conflict {
                    return json(409, serde_json::json!({"error": "revision mismatch"}));
                }
                state.cursor += 1;
                let revision = state.cursor;
                state.records.insert(
                    key.clone(),
                    Stored {
                        revision,
                        deleted: true,
                        value: None,
                    },
                );
                return json(
                    200,
                    serde_json::json!({
                        "collection": "plugin-selections",
                        "key": key,
                        "revision": revision,
                        "deleted": true,
                        "value": serde_json::Value::Null,
                    }),
                );
            }
            json(404, serde_json::json!({"error": "not found"}))
        }
        _ => json(404, serde_json::json!({"error": "not found"})),
    }
}

struct TempDir(PathBuf);

impl TempDir {
    fn new(name: &str) -> Self {
        static COUNTER: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);
        let suffix = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let path = std::env::temp_dir().join(format!(
            "tiktools-sync-{name}-{}-{suffix}-{}",
            std::process::id(),
            COUNTER.fetch_add(1, std::sync::atomic::Ordering::AcqRel)
        ));
        fs::create_dir_all(&path).unwrap();
        Self(path)
    }

    fn join(&self, name: &str) -> PathBuf {
        self.0.join(name)
    }
}

impl Drop for TempDir {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}

/// Drive the loopback callback while `complete_login` is parked, mirroring
/// the real browser flow.
async fn deliver(browser_url: &str, code: &str) {
    let (redirect, expected) = tiktools_route_stub::callback_parts(browser_url);
    let response = reqwest::get(format!("{redirect}?code={code}&state={expected}"))
        .await
        .unwrap();
    assert_eq!(response.status().as_u16(), 200);
}

async fn login(auth: &CloudAuth, code: &str) {
    let begun = auth.begin_login().await.unwrap();
    let waiting = auth.clone();
    let waiter = tokio::spawn(async move { waiting.complete_login().await });
    deliver(&begun.browser_url, code).await;
    waiter.await.unwrap().unwrap();
}

fn coordinator(
    dir: &TempDir,
    mock: &MockSync,
    name: &str,
    store: Arc<dyn TokenStore>,
) -> (CloudAuth, SyncCoordinator) {
    let auth = CloudAuth::new(
        Some(mock.origin.clone()),
        dir.join(&format!("{name}-account.json")),
        store,
    );
    let sync = SyncCoordinator::new(auth.clone(), dir.join(&format!("{name}-sync"))).unwrap();
    sync.set_enabled(true).unwrap();
    (auth, sync)
}
