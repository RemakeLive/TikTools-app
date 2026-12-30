use super::*;

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn two_devices_share_selections() {
    let dir = temp_dir("two-devices");
    let mock = MockSync::start("user-1").await;
    let store_a: Arc<dyn TokenStore> = Arc::new(MemoryTokenStore::new());
    let store_b: Arc<dyn TokenStore> = Arc::new(MemoryTokenStore::new());
    let (auth_a, sync_a) = coordinator(&dir, &mock, "a", store_a);
    let (auth_b, sync_b) = coordinator(&dir, &mock, "b", store_b);
    login(&auth_a, "code-a1").await;
    login(&auth_b, "code-b1").await;
    assert!(sync_a
        .record_local_change("acme.player", "1.2.0", true)
        .unwrap());
    let outcome = sync_a.sync_now().await.unwrap();
    assert_eq!(outcome.pushed, 1);

    let outcome = sync_b.sync_now().await.unwrap();
    let remote: HashMap<_, _> = outcome
        .remote
        .into_iter()
        .map(|r| (r.key, r.selection))
        .collect();
    let selection = remote.get("acme.player").unwrap().as_ref().unwrap();
    assert_eq!(selection.version, "1.2.0");
    assert!(selection.enabled);
    mock.stop();
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn offline_edits_survive_and_upload_later() {
    let dir = temp_dir("offline");
    let port = 18771;
    let mock = MockSync::start_on("user-2", port).await;
    let (auth, sync) = coordinator(&dir, &mock, "a", Arc::new(MemoryTokenStore::new()));
    login(&auth, "code-off1").await;
    // A restarted server keeps its issued tokens (durable auth store); carry
    // them over so the resume below exercises sync, not re-login.
    let exported: serde_json::Value = reqwest::Client::new()
        .get(format!("{}/test/export-tokens", mock.origin))
        .send()
        .await
        .unwrap()
        .json()
        .await
        .unwrap();
    let tokens: HashSet<String> = exported
        .get("tokens")
        .and_then(|v| v.as_array())
        .unwrap()
        .iter()
        .filter_map(|v| v.as_str().map(str::to_owned))
        .collect();
    mock.stop();

    // Offline: staging works, syncing fails, nothing is lost.
    assert!(sync
        .record_local_change("acme.offline", "0.9.0", false)
        .unwrap());
    let error = sync.sync_now().await.unwrap_err();
    assert!(matches!(error, SyncCoordError::Engine(_)), "{error:?}");
    assert_eq!(sync.status().await.pending, 1);

    // Reconnect: the pending edit uploads on the next run.
    let mock = MockSync::start_seeded("user-2", port, tokens).await;
    let outcome = sync.sync_now().await.unwrap();
    assert_eq!(outcome.pushed, 1);
    assert_eq!(sync.status().await.pending, 0);
    mock.stop();
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn conflicting_changes_keep_local_on_choice() {
    let dir = temp_dir("conflict-keep");
    let mock = MockSync::start("user-3").await;
    let (auth_a, sync_a) = coordinator(&dir, &mock, "a", Arc::new(MemoryTokenStore::new()));
    login(&auth_a, "code-c1").await;
    let auth_b = CloudAuth::new(
        Some(mock.origin.clone()),
        dir.path().join("b-account.json"),
        Arc::new(MemoryTokenStore::new()),
    );
    login(&auth_b, "code-c2").await;
    let sync_b = SyncCoordinator::new(auth_b.clone(), dir.path().join("b-sync")).unwrap();
    sync_b.set_enabled(true).unwrap();

    // Both sides edit the same key while apart; A uploads first.
    assert!(sync_a
        .record_local_change("acme.shared", "1.0.0", true)
        .unwrap());
    assert!(sync_b
        .record_local_change("acme.shared", "1.0.0", false)
        .unwrap());
    sync_a.sync_now().await.unwrap();
    let outcome = sync_b.sync_now().await.unwrap();
    assert_eq!(outcome.conflicts, vec!["acme.shared".to_owned()]);

    // Merely discovering the conflict must not apply the remote enabled
    // state to a running local plugin before the user makes a choice.
    assert!(outcome.remote.iter().all(|r| r.key != "acme.shared"));
    let unresolved = sync_b.sync_now().await.unwrap();
    assert_eq!(unresolved.conflicts, vec!["acme.shared".to_owned()]);
    assert!(unresolved.remote.iter().all(|r| r.key != "acme.shared"));

    // Keep local: rebase over the remote revision and upload.
    sync_b.keep_local("acme.shared").unwrap();
    let outcome = sync_b.sync_now().await.unwrap();
    assert_eq!(outcome.pushed, 1);
    assert!(outcome.conflicts.is_empty());
    let outcome = sync_a.sync_now().await.unwrap();
    let remote: HashMap<_, _> = outcome
        .remote
        .into_iter()
        .map(|r| (r.key, r.selection))
        .collect();
    assert!(!remote.get("acme.shared").unwrap().as_ref().unwrap().enabled);
    mock.stop();
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn conflicting_changes_take_remote_on_choice() {
    let dir = temp_dir("conflict-take");
    let mock = MockSync::start("user-4").await;
    let (auth_a, sync_a) = coordinator(&dir, &mock, "a", Arc::new(MemoryTokenStore::new()));
    login(&auth_a, "code-d1").await;
    let auth_b = CloudAuth::new(
        Some(mock.origin.clone()),
        dir.path().join("b-account.json"),
        Arc::new(MemoryTokenStore::new()),
    );
    login(&auth_b, "code-d2").await;
    let sync_b = SyncCoordinator::new(auth_b.clone(), dir.path().join("b-sync")).unwrap();
    sync_b.set_enabled(true).unwrap();

    assert!(sync_a
        .record_local_change("acme.shared", "2.0.0", true)
        .unwrap());
    assert!(sync_b
        .record_local_change("acme.shared", "2.0.0", false)
        .unwrap());
    sync_a.sync_now().await.unwrap();
    let outcome = sync_b.sync_now().await.unwrap();
    assert_eq!(outcome.conflicts, vec!["acme.shared".to_owned()]);

    // Take remote: the local edit is dropped and the server value applies.
    let remote = sync_b.take_remote("acme.shared").unwrap().unwrap();
    assert!(remote.enabled);
    assert_eq!(sync_b.status().await.pending, 0);
    let outcome = sync_b.sync_now().await.unwrap();
    assert!(outcome.conflicts.is_empty());
    assert!(outcome
        .remote
        .iter()
        .any(|r| r.key == "acme.shared" && r.selection.as_ref().is_some_and(|s| s.enabled)));
    mock.stop();
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn expired_cursor_rebuilds_from_snapshot() {
    let dir = temp_dir("expiry");
    let mock = MockSync::start("user-5").await;
    let (auth, sync) = coordinator(&dir, &mock, "a", Arc::new(MemoryTokenStore::new()));
    login(&auth, "code-e1").await;
    assert!(sync
        .record_local_change("acme.keep", "1.0.0", true)
        .unwrap());
    sync.sync_now().await.unwrap();

    reqwest::Client::new()
        .post(format!("{}/test/expire-cursor", mock.origin))
        .send()
        .await
        .unwrap();
    assert!(sync
        .record_local_change("acme.late", "1.0.0", true)
        .unwrap());
    let (pulls_before, rebuilds_before) = {
        let state = mock.inner.lock().unwrap();
        (state.pull_requests, state.rebuild_requests)
    };
    let outcome = sync.sync_now().await.unwrap();
    assert_eq!(outcome.pushed, 1);
    assert_eq!(outcome.pulled, 1);
    {
        let state = mock.inner.lock().unwrap();
        assert_eq!(state.rebuild_requests - rebuilds_before, 1);
        // The initial 410 and the rebuild's catch-up read are both necessary;
        // no extra probe or post-rebuild poll should be dispatched.
        assert_eq!(state.pull_requests - pulls_before, 2);
    }
    let keys: HashSet<_> = outcome.remote.into_iter().map(|r| r.key).collect();
    assert!(keys.contains("acme.keep"));
    assert!(keys.contains("acme.late"));
    mock.stop();
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn delete_propagates_as_tombstone() {
    let dir = temp_dir("delete");
    let mock = MockSync::start("user-6").await;
    let (auth_a, sync_a) = coordinator(&dir, &mock, "a", Arc::new(MemoryTokenStore::new()));
    login(&auth_a, "code-f1").await;
    let auth_b = CloudAuth::new(
        Some(mock.origin.clone()),
        dir.path().join("b-account.json"),
        Arc::new(MemoryTokenStore::new()),
    );
    login(&auth_b, "code-f2").await;
    let sync_b = SyncCoordinator::new(auth_b.clone(), dir.path().join("b-sync")).unwrap();
    sync_b.set_enabled(true).unwrap();

    assert!(sync_a
        .record_local_change("acme.gone", "1.0.0", true)
        .unwrap());
    sync_a.sync_now().await.unwrap();
    sync_b.sync_now().await.unwrap();

    assert!(sync_a.record_local_removal("acme.gone").unwrap());
    sync_a.sync_now().await.unwrap();
    let outcome = sync_b.sync_now().await.unwrap();
    let tombstoned = outcome
        .remote
        .into_iter()
        .find(|r| r.key == "acme.gone")
        .unwrap();
    assert!(tombstoned.selection.is_none());
    mock.stop();
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn duplicate_pulls_are_idempotent() {
    let dir = temp_dir("dupes");
    let mock = MockSync::start("user-7").await;
    let (auth, sync) = coordinator(&dir, &mock, "a", Arc::new(MemoryTokenStore::new()));
    login(&auth, "code-g1").await;
    assert!(sync
        .record_local_change("acme.idem", "3.1.0", true)
        .unwrap());
    let first = sync.sync_now().await.unwrap();
    let second = sync.sync_now().await.unwrap();
    // Push acknowledges the record but does not advance the feed cursor.
    // The next run must count its own echoed change exactly once.
    assert_eq!(second.pulled, 1);
    assert_eq!(second.pushed, 0);
    assert_eq!(first.remote, second.remote);
    let third = sync.sync_now().await.unwrap();
    assert_eq!(third.pulled, 0);
    assert_eq!(third.pushed, 0);
    assert_eq!(second.remote, third.remote);
    mock.stop();
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn server_failure_keeps_pending_and_retries() {
    let dir = temp_dir("failure");
    let mock = MockSync::start("user-8").await;
    let (auth, sync) = coordinator(&dir, &mock, "a", Arc::new(MemoryTokenStore::new()));
    login(&auth, "code-h1").await;
    assert!(sync
        .record_local_change("acme.retry", "1.0.0", true)
        .unwrap());

    reqwest::Client::new()
        .post(format!("{}/test/fail-sync", mock.origin))
        .send()
        .await
        .unwrap();
    let error = sync.sync_now().await.unwrap_err();
    assert!(matches!(error, SyncCoordError::Engine(_)), "{error:?}");
    assert_eq!(sync.status().await.pending, 1);
    assert!(sync.status().await.last_error.is_some());

    reqwest::Client::new()
        .post(format!("{}/test/recover", mock.origin))
        .send()
        .await
        .unwrap();
    let outcome = sync.sync_now().await.unwrap();
    assert_eq!(outcome.pushed, 1);
    assert!(sync.status().await.last_error.is_none());
    mock.stop();
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn account_switch_starts_fresh_and_isolates() {
    let dir = temp_dir("switch");
    let alice = MockSync::start("alice").await;
    let shared = dir.path().join("shared-sync");
    let auth_a = CloudAuth::new(
        Some(alice.origin.clone()),
        dir.path().join("a-account.json"),
        Arc::new(MemoryTokenStore::new()),
    );
    login(&auth_a, "code-i1").await;
    let sync_a = SyncCoordinator::new(auth_a.clone(), &shared).unwrap();
    sync_a.set_enabled(true).unwrap();
    assert!(sync_a
        .record_local_change("acme.alice", "1.0.0", true)
        .unwrap());
    sync_a.sync_now().await.unwrap();
    alice.stop();

    // Same device directory, different account: the stale file is replaced,
    // never merged, and the new account syncs cleanly.
    let bob = MockSync::start("bob").await;
    let auth_b = CloudAuth::new(
        Some(bob.origin.clone()),
        dir.path().join("b-account.json"),
        Arc::new(MemoryTokenStore::new()),
    );
    login(&auth_b, "code-i2").await;
    let sync_b = SyncCoordinator::new(auth_b.clone(), &shared).unwrap();
    assert!(sync_b.is_enabled());
    let outcome = sync_b.sync_now().await.unwrap();
    assert!(outcome.remote.is_empty());
    assert!(sync_b
        .record_local_change("acme.bob", "1.0.0", true)
        .unwrap());
    let outcome = sync_b.sync_now().await.unwrap();
    assert_eq!(outcome.pushed, 1);
    bob.stop();
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn status_and_outcomes_carry_no_secrets() {
    let dir = temp_dir("secrets");
    let mock = MockSync::start("user-9").await;
    let (auth, sync) = coordinator(&dir, &mock, "a", Arc::new(MemoryTokenStore::new()));
    login(&auth, "code-j1").await;
    assert!(sync
        .record_local_change("acme.clean", "1.0.0", true)
        .unwrap());
    let outcome = sync.sync_now().await.unwrap();
    let status = sync.status().await;
    // The coordinator only ever handles selections and status: assert the
    // exact serialized surface carries no credential material.
    let status_text = serde_json::to_value(&status)
        .unwrap()
        .to_string()
        .to_lowercase();
    assert!(!status_text.contains("token"), "{status_text}");
    for remote in &outcome.remote {
        assert!(!remote.key.to_lowercase().contains("token"));
        if let Some(selection) = &remote.selection {
            let text = serde_json::to_value(selection)
                .unwrap()
                .to_string()
                .to_lowercase();
            assert!(!text.contains("token"), "{text}");
        }
    }
    mock.stop();
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn sync_now_restores_stored_session() {
    let dir = temp_dir("restore-sync");
    let mock = MockSync::start("user-11").await;
    let store: Arc<dyn TokenStore> = Arc::new(MemoryTokenStore::new());
    let sidecar = dir.path().join("shared-account.json");

    // First "process": log in, then drop every in-memory handle.
    let auth_a = CloudAuth::new(Some(mock.origin.clone()), sidecar.clone(), store.clone());
    login(&auth_a, "code-r1").await;
    drop(auth_a);

    // Second "process": new handles over the same sidecar and keychain.
    // Staging works without a live session; sync reconnects on demand.
    let auth_b = CloudAuth::new(Some(mock.origin.clone()), sidecar, store);
    assert!(auth_b.session().await.is_none());
    let sync_b = SyncCoordinator::new(auth_b.clone(), dir.path().join("b-sync")).unwrap();
    sync_b.set_enabled(true).unwrap();
    assert!(sync_b
        .record_local_change("acme.restored", "1.0.0", true)
        .unwrap());
    let outcome = sync_b.sync_now().await.unwrap();
    assert_eq!(outcome.pushed, 1);
    assert!(auth_b.session().await.is_some());
    mock.stop();
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn disabled_sync_stages_and_syncs_nothing() {
    let dir = temp_dir("optout");
    let mock = MockSync::start("user-10").await;
    let auth = CloudAuth::new(
        Some(mock.origin.clone()),
        dir.path().join("a-account.json"),
        Arc::new(MemoryTokenStore::new()),
    );
    login(&auth, "code-k1").await;
    let sync = SyncCoordinator::new(auth.clone(), dir.path().join("a-sync")).unwrap();
    assert!(!sync.is_enabled());
    assert!(!sync.record_local_change("acme.off", "1.0.0", true).unwrap());
    assert!(matches!(
        sync.sync_now().await.unwrap_err(),
        SyncCoordError::Disabled
    ));
    sync.set_enabled(true).unwrap();
    assert!(sync.record_local_change("acme.off", "1.0.0", true).unwrap());
    sync.set_enabled(false).unwrap();
    assert!(matches!(
        sync.sync_now().await.unwrap_err(),
        SyncCoordError::Disabled
    ));
    // The staged edit waits; re-enabling resumes without data loss.
    sync.set_enabled(true).unwrap();
    let outcome = sync.sync_now().await.unwrap();
    assert_eq!(outcome.pushed, 1);
    mock.stop();
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn cancelled_sync_releases_the_running_flag() {
    let dir = temp_dir("cancelled");
    let mock = MockSync::start("user-cancel").await;
    let (auth, sync) = coordinator(&dir, &mock, "a", Arc::new(MemoryTokenStore::new()));
    login(&auth, "code-cancel").await;
    assert!(sync
        .record_local_change("acme.cancel", "1.0.0", true)
        .unwrap());

    // Swap the Cloud for a listener that accepts but never answers, so the
    // run parks on the network while holding the running flag.
    let address = mock.origin.trim_start_matches("http://").to_owned();
    mock.stop();
    // The aborted accept loop releases the port asynchronously.
    let stalled = loop {
        match tokio::net::TcpListener::bind(&address).await {
            Ok(listener) => break listener,
            Err(_) => tokio::time::sleep(std::time::Duration::from_millis(10)).await,
        }
    };
    let stall = tokio::spawn(async move {
        let mut held = Vec::new();
        while let Ok((socket, _)) = stalled.accept().await {
            held.push(socket);
        }
    });

    let mut run = Box::pin(sync.sync_now());
    let deadline = tokio::time::Instant::now() + std::time::Duration::from_secs(10);
    while !sync.status().await.syncing {
        assert!(tokio::time::Instant::now() < deadline, "sync never started");
        tokio::select! {
            result = &mut run => panic!("sync finished against a stalled Cloud: {result:?}"),
            () = tokio::time::sleep(std::time::Duration::from_millis(10)) => {}
        }
    }
    // Drop the parked run the way the control plane's request timeout does.
    drop(run);

    assert!(!sync.status().await.syncing);
    // A fresh run gets past the guard (and parks again) instead of failing
    // fast with `AlreadyRunning`.
    let retry = tokio::time::timeout(std::time::Duration::from_millis(200), sync.sync_now()).await;
    assert!(retry.is_err(), "retry did not reach the network: {retry:?}");
    stall.abort();
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn held_v1_ack_preserves_newer_stage_and_frozen_original_on_cas_conflict() {
    let dir = temp_dir("held-v1-ack");
    let mock = MockSync::start("user-held").await;
    let (auth, sync) = coordinator(&dir, &mock, "a", Arc::new(MemoryTokenStore::new()));
    login(&auth, "code-held").await;
    sync.record_local_change("acme.held", "1.0.0", false)
        .unwrap();
    let run = hold_write(&mock, &sync).await;
    sync.record_local_change("acme.held", "2.0.0", true)
        .unwrap();
    mock.held_write.release.notify_one();
    assert!(matches!(
        run.await.unwrap(),
        Err(SyncCoordError::Store(
            cloud_client::StoreError::ConcurrentChange
        ))
    ));
    let saved = cloud_client::StateStore::open(dir.path().join("a-sync"))
        .unwrap()
        .load()
        .unwrap()
        .unwrap();
    assert!(
        matches!(&saved.state.entries["acme.held"].pending.as_ref().unwrap().edit, cloud_client::Edit::Put(value) if value.version == "2.0.0" && value.enabled)
    );
    let session = auth.session().await.unwrap();
    assert!(matches!(
        sync.preview_v2_cutover(&session, &[]),
        Err(SyncCoordError::Protocol(ProtocolFenceError::UncertainV1))
    ));
    let gate = crate::ProtocolFence::open(dir.path().join("a-sync"))
        .unwrap()
        .try_cutover()
        .unwrap();
    let records = gate.uncertain_details(&mock.origin, "user-held").unwrap();
    assert_eq!(records.len(), 1);
    assert_eq!(records[0].key(), "acme.held");
    assert!(
        matches!(&records[0].pending().edit, cloud_client::Edit::Put(value) if value.version == "1.0.0" && !value.enabled)
    );
    assert!(records[0].base_record().is_none());
    mock.stop();
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn cancelled_v1_write_leaves_durable_original_and_releases_cutover_lease() {
    let dir = temp_dir("cancelled-v1-write");
    let mock = MockSync::start("user-write").await;
    let (auth, sync) = coordinator(&dir, &mock, "a", Arc::new(MemoryTokenStore::new()));
    login(&auth, "code-write").await;
    sync.record_local_change("acme.write", "1.0.0", false)
        .unwrap();
    assert_eq!(sync.sync_now().await.unwrap().pushed, 1);
    sync.record_local_change("acme.write", "1.2.3", true)
        .unwrap();
    let run = hold_write(&mock, &sync).await;
    let fence = crate::ProtocolFence::open(dir.path().join("a-sync")).unwrap();
    assert!(matches!(
        fence.try_cutover(),
        Err(crate::ProtocolFenceError::Busy)
    ));
    assert!(matches!(
        sync.set_enabled(false),
        Err(SyncCoordError::Protocol(crate::ProtocolFenceError::Busy))
    ));
    assert!(matches!(
        sync.keep_local("acme.write"),
        Err(SyncCoordError::Protocol(crate::ProtocolFenceError::Busy))
    ));
    assert!(matches!(
        sync.try_reset(),
        Err(SyncCoordError::Protocol(crate::ProtocolFenceError::Busy))
    ));
    assert!(cloud_client::StateStore::open(dir.path().join("a-sync"))
        .unwrap()
        .load()
        .unwrap()
        .is_some());
    run.abort();
    assert!(run.await.unwrap_err().is_cancelled());
    let gate = fence.try_cutover().unwrap();
    let records = gate.uncertain_details(&mock.origin, "user-write").unwrap();
    assert_eq!(records.len(), 1);
    assert_eq!(records[0].key(), "acme.write");
    assert!(
        matches!(&records[0].pending().edit, cloud_client::Edit::Put(value) if value.version == "1.2.3")
    );
    let base = records[0].base_record().unwrap();
    assert_eq!(base.revision, 1);
    assert_eq!(base.value.as_ref().unwrap().version, "1.0.0");
    drop(gate);
    assert!(matches!(
        sync.sync_now().await,
        Err(SyncCoordError::Protocol(
            crate::ProtocolFenceError::UncertainV1
        ))
    ));
    sync.set_enabled(false).unwrap();
    mock.held_write.release.notify_one();
    mock.stop();
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn uncertain_take_cloud_is_fail_closed_until_product_apply_is_durable() {
    let dir = temp_dir("recovery-cloud-apply-pending");
    let mock = MockSync::start("user-recovery").await;
    let (auth, sync) = coordinator(&dir, &mock, "a", Arc::new(MemoryTokenStore::new()));
    login(&auth, "code-recovery").await;
    sync.record_local_change("acme.recovery", "1.2.3", true)
        .unwrap();
    let run = hold_write(&mock, &sync).await;
    run.abort();
    assert!(run.await.unwrap_err().is_cancelled());
    mock.held_write.release.notify_one();

    let store = cloud_client::StateStore::open(dir.path().join("a-sync")).unwrap();
    let before = store.load().unwrap().unwrap();
    assert_eq!(
        sync.uncertain_v1_keys().await.unwrap(),
        vec!["acme.recovery"]
    );
    let review = sync.review_uncertain_v1("acme.recovery").await.unwrap();
    assert_eq!(
        review.remote().unwrap().value.as_ref().unwrap().version,
        "1.2.3"
    );
    assert_take_cloud_refused(&sync, &review, &store, &before).await;
    mock.stop();
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn uncertain_take_absent_cloud_preserves_marker_and_local_selection() {
    let dir = temp_dir("recovery-absent-cloud");
    let mock = MockSync::start("user-recovery-absent").await;
    let (auth, sync) = coordinator(&dir, &mock, "a", Arc::new(MemoryTokenStore::new()));
    login(&auth, "code-recovery-absent").await;
    sync.record_local_change("acme.recovery", "1.2.3", true)
        .unwrap();
    let store = cloud_client::StateStore::open(dir.path().join("a-sync")).unwrap();
    let before = store.load().unwrap().unwrap();
    // Simulate interruption after the marker was flushed but before dispatch.
    let lease = sync.protocol.try_v1().unwrap();
    drop(lease.prepare_upload(&before, "acme.recovery").unwrap());
    drop(lease);

    let review = sync.review_uncertain_v1("acme.recovery").await.unwrap();
    assert!(review.remote().is_none());
    assert_take_cloud_refused(&sync, &review, &store, &before).await;
    mock.stop();
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn uncertain_review_and_resolution_do_not_block_local_staging_during_cloud_reads() {
    let dir = temp_dir("recovery-held-export");
    let mock = MockSync::start("user-recovery-held").await;
    let (auth, sync) = coordinator(&dir, &mock, "a", Arc::new(MemoryTokenStore::new()));
    login(&auth, "code-recovery-held").await;
    lose_first_write_of_recovery(&mock, &sync).await;

    let pending_review = hold_export(&mock, {
        let sync = sync.clone();
        async move { sync.review_uncertain_v1("acme.recovery").await }
    })
    .await;
    sync.record_local_change("acme.recovery", "2.0.0", true)
        .unwrap();
    mock.held_export.release.notify_one();
    let review = pending_review.await.unwrap().unwrap();
    assert!(
        matches!(&review.local().unwrap().pending.as_ref().unwrap().edit,
        cloud_client::Edit::Put(value) if value.version == "2.0.0" && value.enabled)
    );

    mock.held_export
        .armed
        .store(true, std::sync::atomic::Ordering::SeqCst);
    let pending_resolution = {
        let sync = sync.clone();
        tokio::spawn(async move {
            sync.resolve_uncertain_v1(&review, crate::V1RecoveryChoice::KeepLocal)
                .await
        })
    };
    tokio::time::timeout(Duration::from_secs(10), mock.held_export.started.notified())
        .await
        .unwrap();
    sync.record_local_change("acme.recovery", "3.0.0", false)
        .unwrap();
    mock.held_export.release.notify_one();
    assert!(matches!(
        pending_resolution.await.unwrap(),
        Err(SyncCoordError::StaleReview)
    ));
    let saved = cloud_client::StateStore::open(dir.path().join("a-sync"))
        .unwrap()
        .load()
        .unwrap()
        .unwrap();
    assert!(
        matches!(&saved.state.entries["acme.recovery"].pending.as_ref().unwrap().edit,
        cloud_client::Edit::Put(value) if value.version == "3.0.0" && !value.enabled)
    );
    assert_eq!(
        sync.uncertain_v1_keys().await.unwrap(),
        vec!["acme.recovery"]
    );
    mock.stop();
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn uncertain_review_discards_cloud_response_after_logout() {
    let dir = temp_dir("recovery-export-logout");
    let mock = MockSync::start("user-recovery-logout").await;
    let (auth, sync) = coordinator(&dir, &mock, "a", Arc::new(MemoryTokenStore::new()));
    login(&auth, "code-recovery-logout").await;
    lose_first_write_of_recovery(&mock, &sync).await;
    let pending_review = hold_export(&mock, {
        let sync = sync.clone();
        async move { sync.review_uncertain_v1("acme.recovery").await }
    })
    .await;
    auth.logout().await.unwrap();
    mock.held_export.release.notify_one();
    assert!(matches!(
        pending_review.await.unwrap(),
        Err(SyncCoordError::StaleReview)
    ));
    assert!(matches!(
        sync.uncertain_v1_keys().await,
        Err(SyncCoordError::NotSignedIn)
    ));
    mock.stop();
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn completed_first_v1_write_is_saved_before_second_reply_is_lost() {
    let dir = temp_dir("two-v1-writes");
    let mock = MockSync::start("user-two-writes").await;
    let (auth, sync) = coordinator(&dir, &mock, "a", Arc::new(MemoryTokenStore::new()));
    login(&auth, "code-two-writes").await;
    sync.record_local_change("acme.first", "1.0.0", true)
        .unwrap();
    sync.record_local_change("acme.second", "2.0.0", true)
        .unwrap();
    mock.held_write
        .skip
        .store(1, std::sync::atomic::Ordering::SeqCst);
    let run = hold_write(&mock, &sync).await;
    run.abort();
    assert!(run.await.unwrap_err().is_cancelled());
    let state = cloud_client::StateStore::open(dir.path().join("a-sync"))
        .unwrap()
        .load()
        .unwrap()
        .unwrap()
        .state;
    assert!(state.entries["acme.first"].pending.is_none());
    assert_eq!(
        state.entries["acme.first"]
            .remote
            .as_ref()
            .unwrap()
            .revision,
        1
    );
    assert!(state.entries["acme.second"].pending.is_some());
    let gate = crate::ProtocolFence::open(dir.path().join("a-sync"))
        .unwrap()
        .try_cutover()
        .unwrap();
    let records = gate
        .uncertain_details(&mock.origin, "user-two-writes")
        .unwrap();
    assert_eq!(records.len(), 1);
    assert_eq!(records[0].key(), "acme.second");
    assert!(
        matches!(&records[0].pending().edit, cloud_client::Edit::Put(value) if value.version == "2.0.0")
    );
    mock.held_write.release.notify_one();
    mock.stop();
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn switched_account_preserves_uncertain_and_other_queued_legacy_edits() {
    let dir = temp_dir("v1-account-uncertain");
    let mock = MockSync::start("user-a").await;
    let (auth, sync) = coordinator(&dir, &mock, "a", Arc::new(MemoryTokenStore::new()));
    login(&auth, "account-a-code").await;
    sync.record_local_change("acme.a", "1.0.0", false).unwrap();
    sync.record_local_change("acme.z", "2.0.0", true).unwrap();
    let run = hold_write(&mock, &sync).await;
    run.abort();
    assert!(run.await.unwrap_err().is_cancelled());
    let root = dir.path().join("a-sync");
    let original = fs::read(root.join("sync-state.json")).unwrap();
    auth.logout().await.unwrap();
    mock.inner.lock().unwrap().account_id = "user-b".into();
    login(&auth, "account-b-code").await;
    sync.set_enabled(true).unwrap();
    sync.record_local_change("acme.b", "3.0.0", true).unwrap();
    assert_eq!(fs::read(root.join("sync-state.json")).unwrap(), original);
    let fence = crate::ProtocolFence::open(&root).unwrap();
    let state_a = fence
        .legacy_snapshot(&mock.origin, "user-a")
        .unwrap()
        .unwrap()
        .state;
    let state_b = fence
        .legacy_snapshot(&mock.origin, "user-b")
        .unwrap()
        .unwrap()
        .state;
    assert!(state_a.entries["acme.a"].pending.is_some());
    assert!(state_a.entries["acme.z"].pending.is_some());
    assert_eq!(state_b.entries.len(), 1);
    assert!(state_b.entries["acme.b"].pending.is_some());
    let gate = fence.try_cutover().unwrap();
    let unknown = gate.uncertain_details(&mock.origin, "user-a").unwrap();
    assert_eq!(unknown.len(), 1);
    assert_eq!(unknown[0].key(), "acme.a");
    assert_eq!(gate.uncertain_uploads(&mock.origin, "user-b").unwrap(), 0);
    mock.held_write.release.notify_one();
    mock.stop();
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn switched_account_can_use_v1_without_touching_completed_v2_accounts_legacy_file() {
    let dir = temp_dir("v1-account-cutover");
    let mock = MockSync::start("user-a").await;
    let (auth, sync) = coordinator(&dir, &mock, "a", Arc::new(MemoryTokenStore::new()));
    login(&auth, "cutover-a-code").await;
    sync.record_local_change("acme.a", "1.0.0", true).unwrap();
    let root = dir.path().join("a-sync");
    let original = fs::read(root.join("sync-state.json")).unwrap();
    let fence = crate::ProtocolFence::open(&root).unwrap();
    let legacy = fence.legacy_snapshot(&mock.origin, "user-a").unwrap();
    let preview =
        crate::CutoverPreview::new(mock.origin.clone(), "user-a".into(), &[], legacy.as_ref())
            .unwrap();
    let gate = fence.try_cutover().unwrap();
    gate.prepare(&preview, &mock.origin, "user-a", &[]).unwrap();
    let workspace =
        crate::WorkspaceCoordinator::open(&root, mock.origin.clone(), "user-a".into()).unwrap();
    workspace.bootstrap_reviewed(&preview).unwrap();
    gate.finish(&preview, &mock.origin, "user-a").unwrap();
    drop(gate);
    auth.logout().await.unwrap();
    mock.inner.lock().unwrap().account_id = "user-b".into();
    login(&auth, "cutover-b-code").await;
    sync.set_enabled(true).unwrap();
    sync.record_local_change("acme.b", "2.0.0", false).unwrap();
    assert_eq!(fs::read(root.join("sync-state.json")).unwrap(), original);
    let state_b = fence
        .legacy_snapshot(&mock.origin, "user-b")
        .unwrap()
        .unwrap()
        .state;
    assert!(state_b.entries["acme.b"].pending.is_some());
    assert!(fence.try_v2(&mock.origin, "user-a").is_ok());
    assert!(matches!(
        fence.try_v2(&mock.origin, "user-b"),
        Err(crate::ProtocolFenceError::StaleCutover)
    ));
    mock.stop();
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn simultaneous_first_stages_for_distinct_identities_preserve_both() {
    let dir = temp_dir("concurrent-distinct-identities");
    let a = MockSync::start("user-a").await;
    let b = MockSync::start("user-b").await;
    let auth_a = CloudAuth::new(
        Some(a.origin.clone()),
        dir.path().join("account-a.json"),
        Arc::new(MemoryTokenStore::new()),
    );
    let auth_b = CloudAuth::new(
        Some(b.origin.clone()),
        dir.path().join("account-b.json"),
        Arc::new(MemoryTokenStore::new()),
    );
    let root = dir.path().join("shared-sync");
    let sync_a = SyncCoordinator::new(auth_a.clone(), &root).unwrap();
    let sync_b = SyncCoordinator::new(auth_b.clone(), &root).unwrap();
    sync_a.set_enabled(true).unwrap();
    login(&auth_a, "simultaneous-a").await;
    login(&auth_b, "simultaneous-b").await;
    record_concurrently(sync_a, sync_b);
    let fence = crate::ProtocolFence::open(&root).unwrap();
    let first = fence.legacy_snapshot(&a.origin, "user-a").unwrap().unwrap();
    let second = fence.legacy_snapshot(&b.origin, "user-b").unwrap().unwrap();
    assert!(first.state.entries.contains_key("acme.first"));
    assert!(!first.state.entries.contains_key("acme.second"));
    assert!(second.state.entries.contains_key("acme.second"));
    assert!(!second.state.entries.contains_key("acme.first"));
    let original = fs::read(root.join("sync-state.json")).unwrap();
    // Either identity can win the legacy root race. Cut over whichever one
    // landed in a private partition, preserving the root owner's file.
    let root_state = cloud_client::StateStore::open(&root)
        .unwrap()
        .load()
        .unwrap()
        .unwrap()
        .state;
    let (partition_origin, partition_account, root_origin, root_account, partition_snapshot) =
        if root_state.account_id == "user-a" {
            (&b.origin, "user-b", &a.origin, "user-a", &second)
        } else {
            (&a.origin, "user-a", &b.origin, "user-b", &first)
        };
    let preview = crate::CutoverPreview::new(
        partition_origin.clone(),
        partition_account.into(),
        &[],
        Some(partition_snapshot),
    )
    .unwrap();
    let gate = fence.try_cutover().unwrap();
    gate.prepare(&preview, partition_origin, partition_account, &[])
        .unwrap();
    let workspace = crate::WorkspaceCoordinator::open(
        &root,
        partition_origin.clone(),
        partition_account.into(),
    )
    .unwrap();
    workspace.bootstrap_reviewed(&preview).unwrap();
    gate.finish(&preview, partition_origin, partition_account)
        .unwrap();
    drop(gate);
    assert_eq!(fs::read(root.join("sync-state.json")).unwrap(), original);
    assert_eq!(
        fence
            .legacy_snapshot(partition_origin, partition_account)
            .unwrap()
            .unwrap()
            .state,
        partition_snapshot.state
    );
    assert!(fence.try_v2(partition_origin, partition_account).is_ok());
    let lease = fence.try_v1().unwrap();
    assert!(lease.ensure_v1(root_origin, root_account).is_ok());
    assert!(matches!(
        lease.ensure_v1(partition_origin, partition_account),
        Err(crate::ProtocolFenceError::NotV1)
    ));
    drop(lease);
    a.stop();
    b.stop();
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn simultaneous_stages_for_same_identity_preserve_both_edits() {
    let dir = temp_dir("concurrent-same-identity");
    let mock = MockSync::start("user-a").await;
    let (auth, sync_a) = coordinator(&dir, &mock, "a", Arc::new(MemoryTokenStore::new()));
    login(&auth, "simultaneous-same").await;
    let sync_b = SyncCoordinator::new(auth.clone(), dir.path().join("a-sync")).unwrap();
    record_concurrently(sync_a, sync_b);
    let state = crate::ProtocolFence::open(dir.path().join("a-sync"))
        .unwrap()
        .legacy_snapshot(&mock.origin, "user-a")
        .unwrap()
        .unwrap()
        .state;
    assert_eq!(state.entries.len(), 2);
    assert!(state.entries["acme.first"].pending.is_some());
    assert!(state.entries["acme.second"].pending.is_some());
    mock.stop();
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn toggling_reports_the_live_session() {
    let dir = temp_dir("toggle-status");
    let mock = MockSync::start("user-toggle").await;
    let (auth, sync) = coordinator(&dir, &mock, "a", Arc::new(MemoryTokenStore::new()));
    assert!(!sync.set_enabled(true).unwrap().signed_in);
    login(&auth, "code-toggle").await;
    let enabled = sync.set_enabled(true).unwrap();
    assert!(enabled.enabled && enabled.signed_in && !enabled.syncing);
    let disabled = sync.set_enabled(false).unwrap();
    assert!(!disabled.enabled && disabled.signed_in);
    mock.stop();
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn logout_without_sidecar_does_not_stage_or_expose_previous_identity() {
    let dir = temp_dir("signed-out-no-staging");
    let mock = MockSync::start("user-a").await;
    let (auth, sync) = coordinator(&dir, &mock, "a", Arc::new(MemoryTokenStore::new()));
    login(&auth, "signed-out-code").await;
    sync.record_local_change("acme.keep", "1.0.0", true)
        .unwrap();
    let root = dir.path().join("a-sync");
    let original = fs::read(root.join("sync-state.json")).unwrap();
    auth.logout().await.unwrap();
    assert!(!sync
        .record_local_change("acme.after", "2.0.0", true)
        .unwrap());
    assert_eq!(sync.status().await.pending, 0);
    assert_eq!(fs::read(root.join("sync-state.json")).unwrap(), original);
    mock.stop();
}
