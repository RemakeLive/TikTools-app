use super::*;

#[tokio::test]
async fn product_outbox_mode_blocks_legacy_bypasses_across_restart() {
    let dir = TempDir::new("outbox-mode");
    let mock = MockSync::start("user-a").await;
    let (auth, sync) = coordinator(&dir, &mock, "a", Arc::new(MemoryTokenStore::new()));
    login(&auth, "outbox-mode").await;
    assert!(sync
        .record_local_change("acme.one", "1.0.0", false)
        .unwrap());
    let origin = mock.origin.clone();
    let before = sync
        .protocol
        .legacy_snapshot(&origin, "user-a")
        .unwrap()
        .unwrap();
    let gate = sync.protocol.try_cutover().unwrap();
    gate.require_product_outbox(&origin, "user-a").unwrap();
    gate.require_product_outbox(&origin, "user-a").unwrap();
    drop(gate);
    let restarted = SyncCoordinator::new(auth.clone(), dir.join("a-sync")).unwrap();
    assert!(matches!(
        restarted.record_local_change("acme.one", "1.0.0", true),
        Err(SyncCoordError::Protocol(
            crate::ProtocolFenceError::ProductOutboxRequired
        ))
    ));
    assert!(matches!(
        restarted.keep_local("acme.one"),
        Err(SyncCoordError::Protocol(
            crate::ProtocolFenceError::ProductOutboxRequired
        ))
    ));
    assert!(matches!(
        restarted.take_remote("acme.one"),
        Err(SyncCoordError::Protocol(
            crate::ProtocolFenceError::ProductOutboxRequired
        ))
    ));
    assert!(matches!(
        restarted.try_reset(),
        Err(SyncCoordError::Protocol(
            crate::ProtocolFenceError::ProductOutboxRequired
        ))
    ));
    let after = restarted
        .protocol
        .legacy_snapshot(&origin, "user-a")
        .unwrap()
        .unwrap();
    assert_eq!(after.generation, before.generation);
    assert_eq!(after.state, before.state);
    assert!(matches!(
        restarted.sync_now().await,
        Err(SyncCoordError::Protocol(
            crate::ProtocolFenceError::ProductOutboxRequired
        ))
    ));
    let other = restarted.protocol.try_v1().unwrap();
    assert!(other.ensure_legacy_allowed(&origin, "user-b").is_ok());
    drop(other);
    let mut outbox = ProductOutbox::default();
    restarted
        .with_v1_local_edit(|_| outbox.stage("acme.one", 1, true))
        .unwrap();
    assert!(matches!(
        restarted.sync_now_with_outbox(&mut outbox).await,
        Err(SyncCoordError::Protocol(
            crate::ProtocolFenceError::ProductOutboxRequired
        ))
    ));
    let mut guarded = GuardedOutbox {
        inner: outbox,
        held: Arc::new(std::sync::atomic::AtomicBool::new(false)),
        after_next: None,
    };
    assert_eq!(
        restarted
            .sync_now_with_marked_outbox(&mut guarded)
            .await
            .unwrap()
            .pushed,
        1
    );
    mock.stop();
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn marked_product_drain_requires_marker_and_rechecks_it_after_network() {
    use std::sync::atomic::{AtomicBool, Ordering};

    let dir = TempDir::new("marked-product-drain");
    let mock = MockSync::start("user-a").await;
    let (auth, sync) = coordinator(&dir, &mock, "a", Arc::new(MemoryTokenStore::new()));
    login(&auth, "marked-product-drain").await;
    let inner = ProductOutbox::default();
    sync.with_v1_local_edit(|_| inner.stage("acme.one", 1, true))
        .unwrap();
    let held = Arc::new(AtomicBool::new(false));
    let mut outbox = GuardedOutbox {
        inner: inner.clone(),
        held: held.clone(),
        after_next: None,
    };
    let before = mock.inner.lock().unwrap().pull_requests;
    assert!(matches!(
        sync.sync_now_with_marked_outbox(&mut outbox).await,
        Err(SyncCoordError::Protocol(
            ProtocolFenceError::ProductOutboxNotEnabled
        ))
    ));
    assert_eq!(mock.inner.lock().unwrap().pull_requests, before);
    assert!(!held.load(Ordering::SeqCst));
    assert_eq!(inner.0.lock().unwrap().entries.len(), 1);

    let migration = sync.protocol.try_cutover().unwrap();
    migration
        .require_product_outbox(&mock.origin, "user-a")
        .unwrap();
    drop(migration);
    // A plain adapter without a native guard cannot authorize the product path.
    let mut unguarded = inner.clone();
    assert!(matches!(
        sync.sync_now_with_marked_outbox(&mut unguarded).await,
        Err(SyncCoordError::Local(_))
    ));
    assert!(mock.inner.lock().unwrap().records.is_empty());

    // Losing the marker while a candidate is inspected must prevent both
    // the staging checkpoint and the durable outbox acknowledgement.
    let marker = product_outbox_marker(&sync);
    let mut interrupted = GuardedOutbox {
        inner: inner.clone(),
        held: held.clone(),
        after_next: Some(Box::new(move || {
            fs::remove_file(marker).unwrap();
        })),
    };
    assert!(matches!(
        sync.sync_now_with_marked_outbox(&mut interrupted).await,
        Err(SyncCoordError::Protocol(
            ProtocolFenceError::ProductOutboxNotEnabled
        ))
    ));
    assert_eq!(inner.0.lock().unwrap().entries.len(), 1);
    assert!(inner.0.lock().unwrap().receipts.is_empty());
    assert!(mock.inner.lock().unwrap().records.is_empty());
    let snapshot = legacy_state(&sync, &mock);
    assert!(!snapshot.state.entries.contains_key("acme.one"));
    let migration = sync.protocol.try_cutover().unwrap();
    migration
        .require_product_outbox(&mock.origin, "user-a")
        .unwrap();
    drop(migration);

    mock.held_write.armed.store(true, Ordering::SeqCst);
    let runner = {
        let sync = sync.clone();
        let held = held.clone();
        let inner = inner.clone();
        tokio::spawn(async move {
            let mut outbox = GuardedOutbox {
                inner,
                held,
                after_next: None,
            };
            sync.sync_now_with_marked_outbox(&mut outbox).await
        })
    };
    tokio::time::timeout(
        Duration::from_secs(10),
        mock.held_write.committed.notified(),
    )
    .await
    .unwrap();
    // The invocation guard is not held during the HTTP wait.
    assert!(!held.load(Ordering::SeqCst));
    // Simulate loss of the migration marker after the server has committed.
    // The uncertain original must survive and the JSON state must not be
    // acknowledged when the response arrives.
    let marker = product_outbox_marker(&sync);
    fs::remove_file(marker).unwrap();
    mock.held_write.release.notify_one();
    assert!(matches!(
        runner.await.unwrap(),
        Err(SyncCoordError::Protocol(
            ProtocolFenceError::ProductOutboxNotEnabled
        ))
    ));
    let gate = sync.protocol.try_cutover().unwrap();
    assert_eq!(gate.uncertain_uploads(&mock.origin, "user-a").unwrap(), 1);
    drop(gate);
    let snapshot = legacy_state(&sync, &mock);
    assert!(snapshot.state.entries["acme.one"].pending.is_some());
    mock.stop();
}

#[tokio::test]
async fn legacy_reset_still_removes_pending_state_without_product_marker() {
    let dir = TempDir::new("legacy-reset-without-product-marker");
    let mock = MockSync::start("user-a").await;
    let (auth, sync) = coordinator(&dir, &mock, "a", Arc::new(MemoryTokenStore::new()));
    login(&auth, "legacy-reset").await;
    assert!(sync
        .record_local_change("acme.one", "1.0.0", false)
        .unwrap());
    assert!(sync
        .protocol
        .legacy_snapshot(&mock.origin, "user-a")
        .unwrap()
        .is_some());
    sync.try_reset().unwrap();
    assert!(sync
        .protocol
        .legacy_snapshot(&mock.origin, "user-a")
        .unwrap()
        .is_none());
    mock.stop();
}

#[tokio::test]
async fn product_marker_fences_legacy_staging_even_without_valid_enabled_config() {
    let dir = TempDir::new("product-marker-disabled-staging");
    let mock = MockSync::start("user-a").await;
    let (auth, sync) = coordinator(&dir, &mock, "a", Arc::new(MemoryTokenStore::new()));
    login(&auth, "product-marker-disabled").await;
    sync.set_enabled(false).unwrap();
    assert!(!sync
        .record_local_change("acme.one", "1.0.0", false)
        .unwrap());
    sync.set_enabled(true).unwrap();
    let gate = sync.protocol.try_cutover().unwrap();
    gate.require_product_outbox(&mock.origin, "user-a").unwrap();
    drop(gate);
    let rejected = || {
        assert!(matches!(
            sync.record_local_change("acme.one", "1.0.0", true),
            Err(SyncCoordError::Protocol(
                crate::ProtocolFenceError::ProductOutboxRequired
            ))
        ));
        assert!(matches!(
            sync.record_local_removal("acme.one"),
            Err(SyncCoordError::Protocol(
                crate::ProtocolFenceError::ProductOutboxRequired
            ))
        ));
    };
    rejected();
    sync.set_enabled(false).unwrap();
    rejected();
    std::fs::write(&sync.config_path, b"invalid").unwrap();
    rejected();
    std::fs::remove_file(&sync.config_path).unwrap();
    rejected();
    // A truly signed-out context remains local-only; no account's marker is
    // used to authorize or reject edits for an unknown identity.
    auth.logout().await.unwrap();
    assert!(!sync.record_local_change("acme.one", "1.0.0", true).unwrap());
    mock.stop();
}

#[tokio::test]
async fn product_outbox_receipt_rejects_unreviewed_conflict_rebase() {
    let dir = TempDir::new("outbox-receipt-rebase");
    let mock = MockSync::start("user-a").await;
    let (auth, sync) = coordinator(&dir, &mock, "a", Arc::new(MemoryTokenStore::new()));
    login(&auth, "receipt-rebase").await;
    let mut outbox = ProductOutbox::default();
    sync.with_v1_local_edit(|_| outbox.stage("acme.one", 1, true))
        .unwrap();
    outbox.0.lock().unwrap().block_authorization = true;
    assert!(matches!(
        sync.sync_now_with_outbox(&mut outbox).await,
        Err(SyncCoordError::Local(_))
    ));
    seed_disabled_acme_one(&mock);
    outbox.0.lock().unwrap().block_authorization = false;
    let conflict = sync.sync_now_with_outbox(&mut outbox).await.unwrap();
    assert_eq!(conflict.conflicts, vec!["acme.one"]);
    // The unfenced legacy API changes the base; the old receipt must not
    // authorize dispatch of that newly rebased candidate.
    sync.keep_local("acme.one").unwrap();
    assert!(matches!(
        sync.sync_now_with_outbox(&mut outbox).await,
        Err(SyncCoordError::Local(_))
    ));
    assert_eq!(mock.inner.lock().unwrap().records["acme.one"].revision, 1);
    mock.stop();
}

#[tokio::test]
async fn product_outbox_requires_receipt_for_legacy_pending() {
    let dir = TempDir::new("outbox-legacy-pending");
    let mock = MockSync::start("user-a").await;
    let (auth, sync) = coordinator(&dir, &mock, "a", Arc::new(MemoryTokenStore::new()));
    login(&auth, "legacy-pending").await;
    sync.record_local_change("acme.one", "1.0.0", true).unwrap();
    let mut outbox = ProductOutbox::default();
    assert!(matches!(
        sync.sync_now_with_outbox(&mut outbox).await,
        Err(SyncCoordError::Local(_))
    ));
    assert!(!mock.inner.lock().unwrap().records.contains_key("acme.one"));
    assert_eq!(sync.status().await.pending, 1);
    mock.stop();
}

#[tokio::test]
async fn product_outbox_receipt_rejects_another_accounts_newer_source_after_reopen() {
    let dir = TempDir::new("outbox-receipt-identity");
    let mock = MockSync::start("user-a").await;
    let (auth, sync) = coordinator(&dir, &mock, "a", Arc::new(MemoryTokenStore::new()));
    login(&auth, "receipt-a").await;
    let mut outbox = ProductOutbox::default();
    sync.with_v1_local_edit(|_| outbox.stage("acme.one", 1, true))
        .unwrap();
    // Emulate interruption after the outbox-to-receipt transaction and
    // before a marker is published. No HTTP write is dispatched.
    outbox.0.lock().unwrap().block_authorization = true;
    assert!(matches!(
        sync.sync_now_with_outbox(&mut outbox).await,
        Err(SyncCoordError::Local(_))
    ));
    assert!(outbox.0.lock().unwrap().entries.is_empty());
    assert!(outbox.0.lock().unwrap().receipts.contains_key("acme.one"));
    assert!(!mock.inner.lock().unwrap().records.contains_key("acme.one"));
    auth.logout().await.unwrap();
    mock.inner.lock().unwrap().account_id = "user-b".into();
    login(&auth, "receipt-b").await;
    sync.with_v1_local_edit(|ctx| {
        assert_eq!(ctx.unwrap().account_id, "user-b");
        // A different identity changes the same global local source.
        outbox
            .0
            .lock()
            .unwrap()
            .source_generations
            .insert("acme.one".into(), 2);
    })
    .unwrap();
    auth.logout().await.unwrap();
    mock.inner.lock().unwrap().account_id = "user-a".into();
    login(&auth, "receipt-a-again").await;
    drop(sync);
    let reopened = SyncCoordinator::new(auth, dir.join("a-sync")).unwrap();
    outbox.0.lock().unwrap().block_authorization = false;
    assert!(matches!(
        reopened.sync_now_with_outbox(&mut outbox).await,
        Err(SyncCoordError::Local(_))
    ));
    assert!(!mock.inner.lock().unwrap().records.contains_key("acme.one"));
    assert_eq!(reopened.status().await.pending, 1);
    mock.stop();
}

#[tokio::test]
async fn product_outbox_unconfirmed_edit_blocks_old_pending_dispatch() {
    let dir = TempDir::new("outbox-unconfirmed");
    let mock = MockSync::start("v1-user").await;
    let (auth, sync) = coordinator(&dir, &mock, "a", Arc::new(MemoryTokenStore::new()));
    login(&auth, "unconfirmed").await;
    sync.record_local_change("acme.one", "1.0.0", true).unwrap();
    let mut outbox = ProductOutbox::default();
    sync.with_v1_local_edit(|_| outbox.stage("acme.one", 1, false))
        .unwrap();
    outbox.0.lock().unwrap().runtime_unconfirmed = true;
    assert!(matches!(
        sync.sync_now_with_outbox(&mut outbox).await,
        Err(SyncCoordError::Local(_))
    ));
    assert!(!mock.inner.lock().unwrap().records.contains_key("acme.one"));
    assert_eq!(sync.status().await.pending, 1);
    assert_eq!(outbox.0.lock().unwrap().entries.len(), 1);
    outbox.0.lock().unwrap().runtime_unconfirmed = false;
    assert_pushed_disabled_and_stop(&sync, &mut outbox, mock).await;
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn product_outbox_edit_before_marker_supersedes_old_staged_edit() {
    let dir = TempDir::new("outbox-before-marker");
    let mock = MockSync::start("v1-user").await;
    let (auth, sync) = coordinator(&dir, &mock, "a", Arc::new(MemoryTokenStore::new()));
    login(&auth, "before-marker").await;
    sync.record_local_change("acme.one", "1.0.0", true).unwrap();
    let outbox = ProductOutbox::default();
    let running = start_held_outbox_pull(&sync, &mock, &outbox).await;
    sync.with_v1_local_edit(|_| outbox.stage("acme.one", 1, false))
        .unwrap();
    mock.held_pull.release.notify_one();
    assert_eq!(running.await.unwrap().unwrap().pushed, 1);
    assert_eq!(
        mock.inner.lock().unwrap().records["acme.one"]
            .value
            .as_ref()
            .unwrap()["enabled"],
        false
    );
    assert!(outbox.0.lock().unwrap().entries.is_empty());
    mock.stop();
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn product_outbox_edit_after_marker_survives_for_next_sync() {
    let dir = TempDir::new("outbox-after-marker");
    let mock = MockSync::start("v1-user").await;
    let (auth, sync) = coordinator(&dir, &mock, "a", Arc::new(MemoryTokenStore::new()));
    login(&auth, "after-marker").await;
    let outbox = ProductOutbox::default();
    sync.with_v1_local_edit(|_| outbox.stage("acme.one", 1, true))
        .unwrap();
    mock.held_write
        .armed
        .store(true, std::sync::atomic::Ordering::SeqCst);
    let running = {
        let sync = sync.clone();
        let mut outbox = outbox.clone();
        tokio::spawn(async move { sync.sync_now_with_outbox(&mut outbox).await })
    };
    tokio::time::timeout(
        Duration::from_secs(10),
        mock.held_write.committed.notified(),
    )
    .await
    .unwrap();
    sync.with_v1_local_edit(|_| outbox.stage("acme.one", 2, false))
        .unwrap();
    mock.held_write.release.notify_one();
    assert_eq!(running.await.unwrap().unwrap().pushed, 1);
    assert_eq!(
        mock.inner.lock().unwrap().records["acme.one"]
            .value
            .as_ref()
            .unwrap()["enabled"],
        true
    );
    assert_eq!(sync.status().await.pending, 1);
    let mut outbox = outbox.clone();
    assert_pushed_disabled_and_stop(&sync, &mut outbox, mock).await;
}

#[tokio::test]
async fn product_outbox_failed_ack_preserves_candidate_across_reopen() {
    let dir = TempDir::new("outbox-ack-reopen");
    let mock = MockSync::start("v1-user").await;
    let (auth, sync) = coordinator(&dir, &mock, "a", Arc::new(MemoryTokenStore::new()));
    login(&auth, "ack-reopen").await;
    let mut outbox = ProductOutbox::default();
    sync.with_v1_local_edit(|_| outbox.stage("acme.one", 1, true))
        .unwrap();
    outbox.0.lock().unwrap().fail_ack = true;
    assert!(matches!(
        sync.sync_now_with_outbox(&mut outbox).await,
        Err(SyncCoordError::Local(_))
    ));
    assert_eq!(sync.status().await.pending, 1);
    assert!(!mock.inner.lock().unwrap().records.contains_key("acme.one"));
    assert_eq!(outbox.0.lock().unwrap().entries.len(), 1);
    drop(sync);
    let reopened = SyncCoordinator::new(auth, dir.join("a-sync")).unwrap();
    outbox.0.lock().unwrap().fail_ack = false;
    assert_eq!(
        reopened
            .sync_now_with_outbox(&mut outbox)
            .await
            .unwrap()
            .pushed,
        1
    );
    assert_eq!(reopened.status().await.pending, 0);
    assert!(outbox.0.lock().unwrap().entries.is_empty());
    mock.stop();
}
