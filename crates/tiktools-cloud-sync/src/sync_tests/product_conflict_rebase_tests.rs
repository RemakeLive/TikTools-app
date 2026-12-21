use super::*;

#[tokio::test]
async fn product_conflict_review_is_read_only_and_rejects_source_aba() {
    let dir = TempDir::new("product-conflict-review");
    let mock = MockSync::start("user-a").await;
    let (auth, sync) = coordinator(&dir, &mock, "a", Arc::new(MemoryTokenStore::new()));
    login(&auth, "product-conflict-review").await;
    let mut outbox = ProductOutbox::default();
    prepare_product_conflict(&sync, &mock, &mut outbox).await;
    let before = legacy_state(&sync, &mock);
    let review = sync
        .review_product_conflict("acme.one", &mut outbox)
        .await
        .unwrap();
    assert_eq!(review.key(), "acme.one");
    assert_eq!(review.source_generation(), 1);
    assert!(review.pending().conflict);
    assert_eq!(review.cloud().unwrap().revision, 1);
    assert!(!review.cloud().unwrap().value.as_ref().unwrap().enabled);
    assert!(sync
        .product_conflict_review_is_current(&review, &mut outbox)
        .unwrap());
    let other = SyncCoordinator::new(auth.clone(), dir.join("a-sync")).unwrap();
    assert!(!other
        .product_conflict_review_is_current(&review, &mut outbox)
        .unwrap());
    assert_legacy_state_unchanged(&sync, &mock, &before);
    outbox.0.lock().unwrap().proof_epoch_override = Some("b".repeat(64));
    assert!(!sync
        .product_conflict_review_is_current(&review, &mut outbox)
        .unwrap());
    outbox.0.lock().unwrap().proof_epoch_override = None;
    assert!(sync
        .product_conflict_review_is_current(&review, &mut outbox)
        .unwrap());
    // A same-value ABA may reconstruct an identical receipt. Its monotonic
    // source generation still changes, invalidating the earlier review.
    {
        let mut state = outbox.0.lock().unwrap();
        state.source_generations.insert("acme.one".into(), 2);
        state.receipts.get_mut("acme.one").unwrap().1.generation = 2;
    }
    assert!(!sync
        .product_conflict_review_is_current(&review, &mut outbox)
        .unwrap());
    assert_eq!(mock.inner.lock().unwrap().records["acme.one"].revision, 1);
    mock.stop();
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn product_conflict_review_rejects_new_edit_during_cloud_read() {
    let dir = TempDir::new("product-conflict-concurrent");
    let mock = MockSync::start("user-a").await;
    let (auth, sync) = coordinator(&dir, &mock, "a", Arc::new(MemoryTokenStore::new()));
    login(&auth, "product-conflict-concurrent").await;
    let mut outbox = ProductOutbox::default();
    prepare_product_conflict(&sync, &mock, &mut outbox).await;
    let before = legacy_state(&sync, &mock);
    let running = hold_export(&mock, {
        let sync = sync.clone();
        let mut outbox = outbox.clone();
        async move { sync.review_product_conflict("acme.one", &mut outbox).await }
    })
    .await;
    sync.with_v1_local_edit(|_| outbox.stage("acme.one", 2, false))
        .unwrap();
    mock.held_export.release.notify_one();
    assert!(matches!(
        running.await.unwrap(),
        Err(SyncCoordError::StaleReview)
    ));
    assert_legacy_state_unchanged(&sync, &mock, &before);
    assert_eq!(outbox.0.lock().unwrap().entries["acme.one"].generation, 2);
    mock.stop();
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn product_conflict_review_discards_response_after_same_account_relogin() {
    let dir = TempDir::new("product-conflict-relogin");
    let mock = MockSync::start("user-a").await;
    let (auth, sync) = coordinator(&dir, &mock, "a", Arc::new(MemoryTokenStore::new()));
    login(&auth, "product-conflict-before").await;
    let mut outbox = ProductOutbox::default();
    prepare_product_conflict(&sync, &mock, &mut outbox).await;
    let running = hold_export(&mock, {
        let sync = sync.clone();
        let mut outbox = outbox.clone();
        async move { sync.review_product_conflict("acme.one", &mut outbox).await }
    })
    .await;
    auth.logout().await.unwrap();
    login(&auth, "product-conflict-after").await;
    mock.held_export.release.notify_one();
    assert!(matches!(
        running.await.unwrap(),
        Err(SyncCoordError::StaleReview)
    ));
    mock.stop();
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn product_conflict_review_discards_response_after_opt_out_and_in() {
    let dir = TempDir::new("product-conflict-opt-out");
    let mock = MockSync::start("user-a").await;
    let (auth, sync) = coordinator(&dir, &mock, "a", Arc::new(MemoryTokenStore::new()));
    login(&auth, "product-conflict-opt-out").await;
    let mut outbox = ProductOutbox::default();
    prepare_product_conflict(&sync, &mock, &mut outbox).await;
    let running = hold_export(&mock, {
        let sync = sync.clone();
        let mut outbox = outbox.clone();
        async move { sync.review_product_conflict("acme.one", &mut outbox).await }
    })
    .await;
    sync.set_enabled(false).unwrap();
    sync.set_enabled(true).unwrap();
    mock.held_export.release.notify_one();
    assert!(matches!(
        running.await.unwrap(),
        Err(SyncCoordError::StaleReview)
    ));
    mock.stop();
}

#[tokio::test]
async fn product_conflict_review_rejects_cloud_rewind_without_mutation() {
    let dir = TempDir::new("product-conflict-rewind");
    let mock = MockSync::start("user-a").await;
    let (auth, sync) = coordinator(&dir, &mock, "a", Arc::new(MemoryTokenStore::new()));
    login(&auth, "product-conflict-rewind").await;
    let mut outbox = ProductOutbox::default();
    prepare_product_conflict(&sync, &mock, &mut outbox).await;
    let before = legacy_state(&sync, &mock);
    {
        let mut server = mock.inner.lock().unwrap();
        server.records.clear();
        server.cursor = 0;
    }
    assert!(matches!(
        sync.review_product_conflict("acme.one", &mut outbox).await,
        Err(SyncCoordError::Engine(crate::SyncError::Protocol))
    ));
    assert_legacy_state_unchanged(&sync, &mock, &before);
    mock.stop();
}

#[tokio::test]
async fn product_conflict_review_requires_source_proof_before_network() {
    let dir = TempDir::new("product-conflict-source");
    let mock = MockSync::start("user-a").await;
    let (auth, sync) = coordinator(&dir, &mock, "a", Arc::new(MemoryTokenStore::new()));
    login(&auth, "product-conflict-source").await;
    let mut outbox = ProductOutbox::default();
    prepare_product_conflict(&sync, &mock, &mut outbox).await;
    outbox.0.lock().unwrap().block_authorization = true;
    mock.held_export
        .armed
        .store(true, std::sync::atomic::Ordering::SeqCst);
    assert!(matches!(
        sync.review_product_conflict("acme.one", &mut outbox).await,
        Err(SyncCoordError::StaleReview)
    ));
    assert!(mock
        .held_export
        .armed
        .load(std::sync::atomic::Ordering::SeqCst));
    mock.stop();
}

#[tokio::test]
async fn product_keep_local_rebases_only_after_review_and_fresh_cloud_read() {
    let dir = TempDir::new("product-keep-local");
    let mock = MockSync::start("user-a").await;
    let (auth, sync) = coordinator(&dir, &mock, "a", Arc::new(MemoryTokenStore::new()));
    login(&auth, "product-keep-local").await;
    let mut outbox = ProductOutbox::default();
    prepare_product_conflict(&sync, &mock, &mut outbox).await;
    let review = sync
        .review_product_conflict("acme.one", &mut outbox)
        .await
        .unwrap();
    sync.keep_local_product_conflict(&review, &mut outbox)
        .await
        .unwrap();
    assert!(outbox.0.lock().unwrap().rebase.is_none());
    let snapshot = legacy_state(&sync, &mock);
    let pending = snapshot.state.entries["acme.one"].pending.as_ref().unwrap();
    assert_eq!(pending.base_revision, Some(1));
    assert!(!pending.conflict);
    assert_eq!(outbox.0.lock().unwrap().receipts["acme.one"].2, *pending);
    assert_eq!(mock.inner.lock().unwrap().records["acme.one"].revision, 1);
    assert_eq!(
        sync.sync_now_with_outbox(&mut outbox).await.unwrap().pushed,
        1
    );
    assert_eq!(mock.inner.lock().unwrap().records["acme.one"].revision, 2);
    mock.stop();
}

#[tokio::test]
async fn product_keep_local_absent_tombstone_finishes_without_a_write() {
    let dir = TempDir::new("product-keep-absent-delete");
    let mock = MockSync::start("user-a").await;
    let (auth, sync) = coordinator(&dir, &mock, "a", Arc::new(MemoryTokenStore::new()));
    login(&auth, "product-keep-absent-delete").await;
    let mut outbox = ProductOutbox::default();
    sync.with_v1_local_edit(|_| outbox.stage("acme.one", 1, false))
        .unwrap();
    outbox
        .0
        .lock()
        .unwrap()
        .entries
        .get_mut("acme.one")
        .unwrap()
        .edit = crate::V1Edit::Delete;
    outbox.0.lock().unwrap().block_authorization = true;
    assert!(matches!(
        sync.sync_now_with_outbox(&mut outbox).await,
        Err(SyncCoordError::Local(_))
    ));
    outbox.0.lock().unwrap().block_authorization = false;
    assert_eq!(
        sync.sync_now_with_outbox(&mut outbox)
            .await
            .unwrap()
            .conflicts,
        vec!["acme.one"]
    );
    let review = sync
        .review_product_conflict("acme.one", &mut outbox)
        .await
        .unwrap();
    assert!(review.cloud().is_none());
    sync.keep_local_product_conflict(&review, &mut outbox)
        .await
        .unwrap();
    let snapshot = legacy_state(&sync, &mock);
    assert!(snapshot.state.entries["acme.one"].pending.is_none());
    assert!(!outbox.0.lock().unwrap().receipts.contains_key("acme.one"));
    assert_eq!(
        sync.sync_now_with_outbox(&mut outbox).await.unwrap().pushed,
        0
    );
    assert!(!mock.inner.lock().unwrap().records.contains_key("acme.one"));
    mock.stop();
}

#[tokio::test]
async fn product_keep_local_rejects_changed_cloud_without_journal_or_mutation() {
    let dir = TempDir::new("product-keep-stale-cloud");
    let mock = MockSync::start("user-a").await;
    let (auth, sync) = coordinator(&dir, &mock, "a", Arc::new(MemoryTokenStore::new()));
    login(&auth, "product-keep-stale-cloud").await;
    let mut outbox = ProductOutbox::default();
    prepare_product_conflict(&sync, &mock, &mut outbox).await;
    let review = sync
        .review_product_conflict("acme.one", &mut outbox)
        .await
        .unwrap();
    let before = legacy_state(&sync, &mock);
    {
        let mut server = mock.inner.lock().unwrap();
        server.cursor = 2;
        server.records.get_mut("acme.one").unwrap().revision = 2;
    }
    assert!(matches!(
        sync.keep_local_product_conflict(&review, &mut outbox).await,
        Err(SyncCoordError::StaleReview)
    ));
    assert!(outbox.0.lock().unwrap().rebase.is_none());
    assert_legacy_state_unchanged(&sync, &mock, &before);
    mock.stop();
}

#[tokio::test]
async fn previous_consent_rebase_abandon_recovers_after_interrupted_restore() {
    let dir = TempDir::new("previous-consent-rebase");
    let mock = MockSync::start("user-a").await;
    let (auth, sync) = coordinator(&dir, &mock, "a", Arc::new(MemoryTokenStore::new()));
    login(&auth, "previous-consent-rebase").await;
    let mut outbox = ProductOutbox::default();
    prepare_product_conflict(&sync, &mock, &mut outbox).await;
    let original = legacy_state(&sync, &mock);
    interrupt_keep_local(&sync, &mut outbox).await;
    sync.set_enabled(false).unwrap();
    sync.set_enabled(true).unwrap();
    sync.with_v1_local_edit(|_| outbox.stage("acme.one", 2, false))
        .unwrap();

    let recovery = sync
        .review_previous_consent_rebase("acme.one", &mut outbox)
        .await
        .unwrap();
    // A new consent identity revokes the opaque review.
    sync.set_enabled(false).unwrap();
    sync.set_enabled(true).unwrap();
    assert!(sync
        .abandon_previous_consent_rebase(&recovery, &mut outbox)
        .is_err());
    let restarted = SyncCoordinator::new(auth.clone(), dir.join("a-sync")).unwrap();
    let recovery = restarted
        .review_previous_consent_rebase("acme.one", &mut outbox)
        .await
        .unwrap();
    outbox.0.lock().unwrap().fail_rebase_abandon = true;
    assert!(restarted
        .abandon_previous_consent_rebase(&recovery, &mut outbox)
        .is_err());
    let restored = restarted
        .protocol
        .legacy_snapshot(&mock.origin, "user-a")
        .unwrap()
        .unwrap();
    assert_eq!(restored.state, original.state);
    assert!(outbox.0.lock().unwrap().rebase.is_some());
    let restarted = SyncCoordinator::new(auth.clone(), dir.join("a-sync")).unwrap();
    let recovery = restarted
        .review_previous_consent_rebase("acme.one", &mut outbox)
        .await
        .unwrap();
    outbox.0.lock().unwrap().fail_rebase_abandon = false;
    restarted
        .abandon_previous_consent_rebase(&recovery, &mut outbox)
        .unwrap();
    let saved = outbox.0.lock().unwrap();
    assert!(saved.rebase.is_none());
    assert_eq!(saved.entries["acme.one"].generation, 2);
    assert!(saved.receipts.contains_key("acme.one"));
    drop(saved);
    assert_eq!(mock.inner.lock().unwrap().records["acme.one"].revision, 1);
    mock.stop();
}

#[tokio::test]
async fn product_keep_local_recovers_after_json_save_only_after_new_review() {
    let dir = TempDir::new("product-keep-recover-json");
    let mock = MockSync::start("user-a").await;
    let (auth, sync) = coordinator(&dir, &mock, "a", Arc::new(MemoryTokenStore::new()));
    login(&auth, "product-keep-recover-json").await;
    let mut outbox = ProductOutbox::default();
    interrupt_keep_local_rebase(&sync, &mock, &mut outbox).await;
    assert!(outbox.0.lock().unwrap().rebase.is_some());
    assert!(matches!(
        sync.sync_now_with_outbox(&mut outbox).await,
        Err(SyncCoordError::Local(_))
    ));
    assert_eq!(mock.inner.lock().unwrap().records["acme.one"].revision, 1);
    let restarted = SyncCoordinator::new(auth.clone(), dir.join("a-sync")).unwrap();
    outbox.0.lock().unwrap().proof_epoch_override = Some("b".repeat(64));
    let recovery = restarted
        .review_keep_local_recovery("acme.one", &mut outbox)
        .await
        .unwrap();
    outbox.0.lock().unwrap().fail_rebase_finish = false;
    restarted
        .resume_keep_local_recovery(&recovery, &mut outbox)
        .await
        .unwrap();
    assert!(outbox.0.lock().unwrap().rebase.is_none());
    assert_eq!(mock.inner.lock().unwrap().records["acme.one"].revision, 1);
    assert_eq!(
        restarted
            .sync_now_with_outbox(&mut outbox)
            .await
            .unwrap()
            .pushed,
        1
    );
    mock.stop();
}

#[tokio::test]
async fn product_keep_local_preserves_a_newer_edit_after_interrupted_rebase() {
    let dir = TempDir::new("product-keep-newer-after-crash");
    let mock = MockSync::start("user-a").await;
    let (auth, sync) = coordinator(&dir, &mock, "a", Arc::new(MemoryTokenStore::new()));
    login(&auth, "product-keep-newer-after-crash").await;
    let mut outbox = ProductOutbox::default();
    interrupt_keep_local_rebase(&sync, &mock, &mut outbox).await;
    sync.with_v1_local_edit(|_| outbox.stage("acme.one", 2, false))
        .unwrap();
    let restarted = SyncCoordinator::new(auth.clone(), dir.join("a-sync")).unwrap();
    assert!(matches!(
        restarted
            .review_keep_local_recovery("acme.one", &mut outbox)
            .await,
        Err(SyncCoordError::StaleReview)
    ));
    assert!(matches!(
        restarted.sync_now_with_outbox(&mut outbox).await,
        Err(SyncCoordError::Local(_))
    ));
    let state = outbox.0.lock().unwrap();
    assert!(state.rebase.is_some());
    assert_eq!(state.entries["acme.one"].generation, 2);
    drop(state);
    assert_eq!(mock.inner.lock().unwrap().records["acme.one"].revision, 1);
    mock.stop();
}

#[tokio::test]
async fn product_abandon_restores_original_conflict_before_draining_newer_candidate() {
    let dir = TempDir::new("product-abandon-before");
    let mock = MockSync::start("user-a").await;
    let (auth, sync) = coordinator(&dir, &mock, "a", Arc::new(MemoryTokenStore::new()));
    login(&auth, "product-abandon-before").await;
    let mut outbox = ProductOutbox::default();
    prepare_product_conflict(&sync, &mock, &mut outbox).await;
    let original = legacy_state(&sync, &mock);
    let review = sync
        .review_product_conflict("acme.one", &mut outbox)
        .await
        .unwrap();
    outbox.0.lock().unwrap().fail_rebase_prepare_after_persist = true;
    assert!(sync
        .keep_local_product_conflict(&review, &mut outbox)
        .await
        .is_err());
    sync.with_v1_local_edit(|_| outbox.stage("acme.one", 2, false))
        .unwrap();
    let review = sync
        .review_keep_local_abandon("acme.one", &mut outbox)
        .await
        .unwrap();
    assert_eq!(review.candidate().generation, 2);
    sync.abandon_keep_local_recovery(&review, &mut outbox)
        .unwrap();
    let restored = legacy_state(&sync, &mock);
    assert_eq!(restored.generation, original.generation);
    assert_eq!(restored.state, original.state);
    assert!(outbox.0.lock().unwrap().rebase.is_none());
    let result = sync.sync_now_with_outbox(&mut outbox).await.unwrap();
    assert_eq!(result.pushed, 0);
    assert_eq!(result.conflicts, vec!["acme.one"]);
    let staged = legacy_state(&sync, &mock);
    let pending = staged.state.entries["acme.one"].pending.as_ref().unwrap();
    assert!(pending.conflict);
    assert_eq!(
        pending.base_revision,
        original.state.entries["acme.one"]
            .pending
            .as_ref()
            .unwrap()
            .base_revision
    );
    assert!(matches!(&pending.edit, crate::V1Edit::Put(selection) if !selection.enabled));
    assert_eq!(mock.inner.lock().unwrap().records["acme.one"].revision, 1);
    mock.stop();
}

#[tokio::test]
async fn product_abandon_recovers_after_restoring_json_and_retains_newer_edit() {
    let dir = TempDir::new("product-abandon-restored");
    let mock = MockSync::start("user-a").await;
    let (auth, sync) = coordinator(&dir, &mock, "a", Arc::new(MemoryTokenStore::new()));
    login(&auth, "product-abandon-restored").await;
    let mut outbox = ProductOutbox::default();
    prepare_product_conflict(&sync, &mock, &mut outbox).await;
    let original = legacy_state(&sync, &mock);
    interrupt_keep_local(&sync, &mut outbox).await;
    sync.with_v1_local_edit(|_| outbox.stage("acme.one", 2, false))
        .unwrap();
    let review = sync
        .review_keep_local_abandon("acme.one", &mut outbox)
        .await
        .unwrap();
    outbox.0.lock().unwrap().fail_rebase_abandon = true;
    assert!(matches!(
        sync.abandon_keep_local_recovery(&review, &mut outbox),
        Err(SyncCoordError::StaleReview)
    ));
    let restored = legacy_state(&sync, &mock);
    assert_eq!(restored.generation, original.generation + 2);
    assert_eq!(restored.state, original.state);
    assert!(outbox.0.lock().unwrap().rebase.is_some());
    assert!(matches!(
        sync.sync_now_with_outbox(&mut outbox).await,
        Err(SyncCoordError::Local(_))
    ));
    let restarted = SyncCoordinator::new(auth.clone(), dir.join("a-sync")).unwrap();
    assert!(matches!(
        restarted.abandon_keep_local_recovery(&review, &mut outbox),
        Err(SyncCoordError::StaleReview)
    ));
    outbox.0.lock().unwrap().proof_epoch_override = Some("b".repeat(64));
    let fresh = restarted
        .review_keep_local_abandon("acme.one", &mut outbox)
        .await
        .unwrap();
    outbox.0.lock().unwrap().fail_rebase_abandon = false;
    restarted
        .abandon_keep_local_recovery(&fresh, &mut outbox)
        .unwrap();
    assert!(outbox.0.lock().unwrap().rebase.is_none());
    assert_eq!(outbox.0.lock().unwrap().entries["acme.one"].generation, 2);
    let result = restarted.sync_now_with_outbox(&mut outbox).await.unwrap();
    assert_eq!(result.pushed, 0);
    assert_eq!(result.conflicts, vec!["acme.one"]);
    mock.stop();
}

#[tokio::test]
async fn product_abandon_rejects_review_if_candidate_or_consent_changes() {
    let dir = TempDir::new("product-abandon-stale");
    let mock = MockSync::start("user-a").await;
    let (auth, sync) = coordinator(&dir, &mock, "a", Arc::new(MemoryTokenStore::new()));
    login(&auth, "product-abandon-stale").await;
    let mut outbox = ProductOutbox::default();
    prepare_product_conflict(&sync, &mock, &mut outbox).await;
    interrupt_keep_local(&sync, &mut outbox).await;
    sync.with_v1_local_edit(|_| outbox.stage("acme.one", 2, false))
        .unwrap();
    let review = sync
        .review_keep_local_abandon("acme.one", &mut outbox)
        .await
        .unwrap();
    let before = legacy_state(&sync, &mock);
    sync.with_v1_local_edit(|_| outbox.stage("acme.one", 3, true))
        .unwrap();
    assert!(matches!(
        sync.abandon_keep_local_recovery(&review, &mut outbox),
        Err(SyncCoordError::StaleReview)
    ));
    assert_legacy_state_unchanged(&sync, &mock, &before);
    let current = sync
        .review_keep_local_abandon("acme.one", &mut outbox)
        .await
        .unwrap();
    sync.set_enabled(false).unwrap();
    assert!(sync
        .abandon_keep_local_recovery(&current, &mut outbox)
        .is_err());
    let state = outbox.0.lock().unwrap();
    assert!(state.rebase.is_some());
    assert_eq!(state.entries["acme.one"].generation, 3);
    drop(state);
    mock.stop();
}

#[tokio::test]
async fn superseded_rebase_local_only_source_restores_conflict_without_runtime_confirmation() {
    let dir = TempDir::new("superseded-rebase-local-only");
    let mock = MockSync::start("user-a").await;
    let (auth, sync) = coordinator(&dir, &mock, "a", Arc::new(MemoryTokenStore::new()));
    login(&auth, "superseded-rebase-local-only").await;
    let mut outbox = ProductOutbox::default();
    prepare_product_conflict(&sync, &mock, &mut outbox).await;
    let original = legacy_state(&sync, &mock);
    let reviewed = sync
        .review_product_conflict("acme.one", &mut outbox)
        .await
        .unwrap();
    outbox.0.lock().unwrap().fail_rebase_prepare_after_persist = true;
    assert!(sync
        .keep_local_product_conflict(&reviewed, &mut outbox)
        .await
        .is_err());
    assert!(matches!(
        sync.review_superseded_rebase("acme.one", &mut outbox).await,
        Err(SyncCoordError::StaleReview)
    ));
    sync.with_v1_local_edit(|_| {
        let mut state = outbox.0.lock().unwrap();
        state.source_generations.insert("acme.one".into(), 2);
        state.runtime_unconfirmed = true;
    })
    .unwrap();
    let review = sync
        .review_superseded_rebase("acme.one", &mut outbox)
        .await
        .unwrap();
    assert_eq!(review.source_generation(), 2);
    assert_eq!(review.intent().account_id(), "user-a");
    sync.abandon_superseded_rebase(&review, &mut outbox)
        .unwrap();
    let restored = legacy_state(&sync, &mock);
    assert_eq!(restored.generation, original.generation);
    assert_eq!(restored.state, original.state);
    assert!(outbox.0.lock().unwrap().rebase.is_none());
    // A stale receipt cannot authorize a new review or an upload, even after
    // native runtime confirmation. The restored conflict remains visible.
    outbox.0.lock().unwrap().runtime_unconfirmed = false;
    assert!(matches!(
        sync.review_product_conflict("acme.one", &mut outbox).await,
        Err(SyncCoordError::StaleReview)
    ));
    let result = sync.sync_now_with_outbox(&mut outbox).await.unwrap();
    assert_eq!(result.pushed, 0);
    assert_eq!(result.conflicts, vec!["acme.one"]);
    assert_eq!(mock.inner.lock().unwrap().records["acme.one"].revision, 1);
    mock.stop();
}

#[tokio::test]
async fn superseded_rebase_keeps_foreign_candidate_and_recovers_after_restoring_json() {
    let dir = TempDir::new("superseded-rebase-foreign-crash");
    let mock = MockSync::start("user-a").await;
    let (auth, sync) = coordinator(&dir, &mock, "a", Arc::new(MemoryTokenStore::new()));
    login(&auth, "superseded-rebase-foreign-crash").await;
    let mut outbox = ProductOutbox::default();
    prepare_product_conflict(&sync, &mock, &mut outbox).await;
    let original = legacy_state(&sync, &mock);
    let reviewed = sync
        .review_product_conflict("acme.one", &mut outbox)
        .await
        .unwrap();
    outbox.0.lock().unwrap().fail_rebase_finish = true;
    assert!(sync
        .keep_local_product_conflict(&reviewed, &mut outbox)
        .await
        .is_err());
    // This represents another account's private candidate. The generic
    // review captures only the global generation, never the candidate body.
    sync.with_v1_local_edit(|_| outbox.stage("acme.one", 2, false))
        .unwrap();
    let foreign_candidate = outbox.0.lock().unwrap().entries["acme.one"].clone();
    let receipt = outbox.0.lock().unwrap().receipts["acme.one"].clone();
    let review = sync
        .review_superseded_rebase("acme.one", &mut outbox)
        .await
        .unwrap();
    outbox.0.lock().unwrap().fail_rebase_abandon = true;
    assert!(matches!(
        sync.abandon_superseded_rebase(&review, &mut outbox),
        Err(SyncCoordError::StaleReview)
    ));
    let restored = legacy_state(&sync, &mock);
    assert_eq!(restored.generation, original.generation + 2);
    assert_eq!(restored.state, original.state);
    {
        let state = outbox.0.lock().unwrap();
        assert!(state.rebase.is_some());
        assert_eq!(state.entries["acme.one"], foreign_candidate);
        assert_eq!(state.receipts["acme.one"], receipt);
    }
    let restarted = SyncCoordinator::new(auth.clone(), dir.join("a-sync")).unwrap();
    assert!(matches!(
        restarted.abandon_superseded_rebase(&review, &mut outbox),
        Err(SyncCoordError::StaleReview)
    ));
    let before_change = restarted
        .review_superseded_rebase("acme.one", &mut outbox)
        .await
        .unwrap();
    restarted
        .with_v1_local_edit(|_| {
            outbox
                .0
                .lock()
                .unwrap()
                .source_generations
                .insert("acme.one".into(), 3);
        })
        .unwrap();
    outbox.0.lock().unwrap().fail_rebase_abandon = false;
    assert!(matches!(
        restarted.abandon_superseded_rebase(&before_change, &mut outbox),
        Err(SyncCoordError::StaleReview)
    ));
    let new_review = restarted
        .review_superseded_rebase("acme.one", &mut outbox)
        .await
        .unwrap();
    assert_eq!(new_review.source_generation(), 3);
    restarted
        .abandon_superseded_rebase(&new_review, &mut outbox)
        .unwrap();
    let state = outbox.0.lock().unwrap();
    assert!(state.rebase.is_none());
    assert_eq!(state.entries["acme.one"], foreign_candidate);
    assert_eq!(state.receipts["acme.one"], receipt);
    drop(state);
    assert_eq!(mock.inner.lock().unwrap().records["acme.one"].revision, 1);
    mock.stop();
}

#[tokio::test]
async fn product_keep_local_recovers_after_lost_prepare_outcome() {
    let dir = TempDir::new("product-keep-recover-before");
    let mock = MockSync::start("user-a").await;
    let (auth, sync) = coordinator(&dir, &mock, "a", Arc::new(MemoryTokenStore::new()));
    login(&auth, "product-keep-recover-before").await;
    let mut outbox = ProductOutbox::default();
    prepare_product_conflict(&sync, &mock, &mut outbox).await;
    let review = sync
        .review_product_conflict("acme.one", &mut outbox)
        .await
        .unwrap();
    let before = legacy_state(&sync, &mock);
    outbox.0.lock().unwrap().fail_rebase_prepare_after_persist = true;
    assert!(matches!(
        sync.keep_local_product_conflict(&review, &mut outbox).await,
        Err(SyncCoordError::Local(_))
    ));
    assert!(outbox.0.lock().unwrap().rebase.is_some());
    assert_legacy_state_unchanged(&sync, &mock, &before);
    let restarted = SyncCoordinator::new(auth.clone(), dir.join("a-sync")).unwrap();
    let recovery = restarted
        .review_keep_local_recovery("acme.one", &mut outbox)
        .await
        .unwrap();
    restarted
        .resume_keep_local_recovery(&recovery, &mut outbox)
        .await
        .unwrap();
    assert!(outbox.0.lock().unwrap().rebase.is_none());
    assert_eq!(mock.inner.lock().unwrap().records["acme.one"].revision, 1);
    mock.stop();
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn product_keep_local_rejects_new_source_during_fresh_cloud_read() {
    let dir = TempDir::new("product-keep-new-source");
    let mock = MockSync::start("user-a").await;
    let (auth, sync) = coordinator(&dir, &mock, "a", Arc::new(MemoryTokenStore::new()));
    login(&auth, "product-keep-new-source").await;
    let mut outbox = ProductOutbox::default();
    prepare_product_conflict(&sync, &mock, &mut outbox).await;
    let review = sync
        .review_product_conflict("acme.one", &mut outbox)
        .await
        .unwrap();
    let running = hold_export(&mock, {
        let sync = sync.clone();
        let mut outbox = outbox.clone();
        async move { sync.keep_local_product_conflict(&review, &mut outbox).await }
    })
    .await;
    sync.with_v1_local_edit(|_| outbox.stage("acme.one", 2, false))
        .unwrap();
    mock.held_export.release.notify_one();
    assert!(matches!(
        running.await.unwrap(),
        Err(SyncCoordError::StaleReview)
    ));
    let state = outbox.0.lock().unwrap();
    assert!(state.rebase.is_none());
    assert_eq!(state.entries["acme.one"].generation, 2);
    drop(state);
    mock.stop();
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn product_keep_local_journal_blocks_a_concurrent_sync_checkpoint() {
    let dir = TempDir::new("product-keep-concurrent-checkpoint");
    let mock = MockSync::start("user-a").await;
    let (auth, sync) = coordinator(&dir, &mock, "a", Arc::new(MemoryTokenStore::new()));
    login(&auth, "product-keep-concurrent-checkpoint").await;
    let mut outbox = ProductOutbox::default();
    prepare_product_conflict(&sync, &mock, &mut outbox).await;
    let review = sync
        .review_product_conflict("acme.one", &mut outbox)
        .await
        .unwrap();
    let running = start_held_outbox_pull(&sync, &mock, &outbox).await;
    outbox.0.lock().unwrap().fail_rebase_finish = true;
    assert!(matches!(
        sync.keep_local_product_conflict(&review, &mut outbox).await,
        Err(SyncCoordError::StaleReview)
    ));
    let saved = legacy_state(&sync, &mock);
    mock.held_pull.release.notify_one();
    assert!(matches!(
        running.await.unwrap(),
        Err(SyncCoordError::Local(_))
    ));
    let after = legacy_state(&sync, &mock);
    assert_eq!(saved.generation, after.generation);
    assert_eq!(saved.state, after.state);
    assert!(outbox.0.lock().unwrap().rebase.is_some());
    mock.stop();
}
