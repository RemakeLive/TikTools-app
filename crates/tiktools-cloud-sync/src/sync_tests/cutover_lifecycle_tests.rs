use super::*;

#[tokio::test]
async fn v2_resume_requires_fresh_review_exact_session_and_unchanged_workspace() {
    for finish in [false, true] {
        let dir = temp_dir("v2-resume-consent");
        let mock = MockSync::start("resume-user").await;
        let (auth, sync) = coordinator(&dir, &mock, "a", Arc::new(MemoryTokenStore::new()));
        login(&auth, "resume-before").await;
        sync.record_local_change("acme.plugin", "1.0.0", false)
            .unwrap();
        let session = auth.session().await.unwrap();
        let original_epoch = sync.capture_config_epoch(&session).unwrap();
        let preview = sync.preview_v2_cutover(&session, &[]).unwrap();
        let lease = sync.protocol.try_cutover().unwrap();
        lease
            .prepare(&preview, &mock.origin, "resume-user", &[])
            .unwrap();
        let workspace = crate::WorkspaceCoordinator::open(
            dir.path().join("a-sync"),
            mock.origin.clone(),
            "resume-user".into(),
        )
        .unwrap();
        if finish {
            workspace.bootstrap_reviewed(&preview).unwrap();
            lease.finish(&preview, &mock.origin, "resume-user").unwrap();
        }
        drop(lease);
        sync.set_enabled(false).unwrap();
        #[cfg(unix)]
        if finish {
            use std::os::unix::{ffi::OsStrExt, fs::symlink};
            let backup = sync.config_path.with_extension("saved");
            fs::rename(&sync.config_path, &backup).unwrap();
            symlink(&backup, &sync.config_path).unwrap();
            assert!(sync.review_v2_resume(&session, None).is_err());
            assert!(!sync.is_enabled());
            fs::remove_file(&sync.config_path).unwrap();
            let fifo = std::ffi::CString::new(sync.config_path.as_os_str().as_bytes()).unwrap();
            // SAFETY: the CString is NUL-terminated and references the private
            // fixture path for the duration of the call.
            assert_eq!(unsafe { libc::mkfifo(fifo.as_ptr(), 0o600) }, 0);
            let (done, result) = std::sync::mpsc::channel();
            let worker_sync = sync.clone();
            let worker_session = session.clone();
            std::thread::spawn(move || {
                let _ = done.send(worker_sync.review_v2_resume(&worker_session, None).is_err());
            });
            assert!(result
                .recv_timeout(Duration::from_secs(2))
                .expect("FIFO read must not block"));
            assert!(sync.with_v1_local_edit(|_| ()).is_err());
            fs::remove_file(&sync.config_path).unwrap();
            fs::rename(&backup, &sync.config_path).unwrap();
        }
        if finish {
            let store = cloud_client::WorkspaceStore::open(
                dir.path().join("a-sync"),
                &mock.origin,
                "resume-user",
            )
            .unwrap();
            let original = store.load().unwrap().unwrap();
            let mut incomplete = original.state.clone();
            incomplete.bootstrap_complete = false;
            let changed = store.save(Some(original.generation), &incomplete).unwrap();
            assert!(sync.review_v2_resume(&session, None).is_err());
            assert_eq!(store.load().unwrap().unwrap().state, incomplete);
            store
                .save(Some(changed.generation), &original.state)
                .unwrap();
        }
        assert!(sync
            .review_v2_resume(&session, if finish { Some(&[]) } else { None })
            .is_err());
        let inputs = (!finish).then_some(&[][..]);
        let review = sync.review_v2_resume(&session, inputs).unwrap();
        // A workspace change invalidates the exact review, even when the
        // resulting data would be valid for a later, separately reviewed run.
        if finish {
            let key = cloud_client::WorkspaceKey::new("plugin-selections", "acme.other").unwrap();
            let value = serde_json::to_value(PluginSelection {
                schema_version: 1,
                plugin_id: "acme.other".into(),
                version: "1.0.0".into(),
                enabled: true,
            })
            .unwrap();
            workspace
                .stage(key, cloud_client::WorkspaceEdit::Put(value))
                .unwrap();
        } else {
            workspace.bootstrap_reviewed(&preview).unwrap();
        }
        assert!(sync.confirm_v2_resume(&review).is_err());
        assert!(!sync.is_enabled());
        let review = sync.review_v2_resume(&session, inputs).unwrap();
        let other = SyncCoordinator::new(auth.clone(), dir.path().join("a-sync")).unwrap();
        assert!(other.confirm_v2_resume(&review).is_err());
        let store = cloud_client::WorkspaceStore::open(
            dir.path().join("a-sync"),
            &mock.origin,
            "resume-user",
        )
        .unwrap();
        store
            .try_with_locked_snapshot::<_, SyncCoordError>(|_| {
                assert!(matches!(
                    sync.confirm_v2_resume(&review),
                    Err(SyncCoordError::Protocol(ProtocolFenceError::Busy))
                ));
                Ok(())
            })
            .unwrap()
            .unwrap();
        sync.set_enabled(false).unwrap();
        assert!(sync.confirm_v2_resume(&review).is_err());
        let review = sync.review_v2_resume(&session, inputs).unwrap();
        auth.logout().await.unwrap();
        login(&auth, "resume-after").await;
        assert!(sync.confirm_v2_resume(&review).is_err());
        let current = auth.session().await.unwrap();
        let review = sync.review_v2_resume(&current, inputs).unwrap();
        let before = workspace.snapshot().unwrap();
        sync.confirm_v2_resume(&review).unwrap();
        assert!(sync.is_enabled());
        assert!(!sync.is_config_epoch_current(&original_epoch, &session));
        let bytes = fs::read(&sync.config_path).unwrap();
        let scoped: serde_json::Value = serde_json::from_slice(&bytes).unwrap();
        assert_eq!(scoped["version"], 2);
        let mut no_scope = scoped.clone();
        no_scope.as_object_mut().unwrap().remove("scope");
        let mut null_scope = scoped.clone();
        null_scope["scope"] = serde_json::Value::Null;
        let mut wrong_version = scoped.clone();
        wrong_version["version"] = serde_json::json!(1);
        let mut future_version = scoped.clone();
        future_version["version"] = serde_json::json!(3);
        for corrupted in [no_scope, null_scope, wrong_version, future_version] {
            fs::write(&sync.config_path, serde_json::to_vec(&corrupted).unwrap()).unwrap();
            assert!(!sync.is_enabled());
            assert!(sync.capture_v2_config_epoch(&current).is_none());
            assert!(sync.with_v1_local_edit(|_| ()).is_err());
            assert!(sync
                .record_local_change("acme.other", "1.0.0", true)
                .is_err());
        }
        fs::write(&sync.config_path, bytes).unwrap();
        let after = workspace.snapshot().unwrap();
        assert_eq!(before.generation, after.generation);
        assert_eq!(before.state, after.state);
        assert!(sync.confirm_v2_resume(&review).is_err());
        // The explicit v2 decision for A cannot turn on B's v1 or v2 sync.
        assert!(sync.capture_v2_config_epoch(&current).is_some());
        auth.logout().await.unwrap();
        mock.inner.lock().unwrap().account_id = "other-user".into();
        login(&auth, "resume-other").await;
        let other_session = auth.session().await.unwrap();
        assert!(!sync.is_enabled());
        assert!(sync.capture_config_epoch(&other_session).is_none());
        assert!(sync.capture_v2_config_epoch(&other_session).is_none());
        assert!(!sync
            .record_local_change("acme.other", "1.0.0", true)
            .unwrap());
        assert!(sync
            .with_v1_local_edit(|context| context.is_none())
            .unwrap());
        assert!(sync.sync_now().await.is_err());
        // A fresh legacy opt-in for B is not a v2 authorization for either
        // account, including when the user later switches back to A.
        sync.set_enabled(true).unwrap();
        assert!(sync.capture_v2_config_epoch(&other_session).is_none());
        auth.logout().await.unwrap();
        mock.inner.lock().unwrap().account_id = "resume-user".into();
        login(&auth, "resume-return").await;
        assert!(sync.is_enabled());
        let returned = auth.session().await.unwrap();
        assert!(sync.capture_config_epoch(&returned).is_some());
        assert!(sync.capture_v2_config_epoch(&returned).is_none());
        sync.set_enabled(false).unwrap();
        let renewed = sync.review_v2_resume(&returned, inputs).unwrap();
        sync.confirm_v2_resume(&renewed).unwrap();
        let scoped_epoch = sync.capture_v2_config_epoch(&returned).unwrap();
        assert!(auth
            .with_current_session(&returned, || sync
                .is_v2_config_epoch_current(&scoped_epoch, &returned))
            .unwrap());
        mock.stop();
    }
}

#[tokio::test]
async fn opt_out_remains_available_during_and_after_cutover_without_discarding_data() {
    for finish in [false, true] {
        let dir = temp_dir("cutover-opt-out");
        let mock = MockSync::start("cutover-user").await;
        let (auth, sync) = coordinator(&dir, &mock, "a", Arc::new(MemoryTokenStore::new()));
        login(&auth, "cutover-opt-out").await;
        sync.record_local_change("acme.plugin", "1.0.0", false)
            .unwrap();
        let session = auth.session().await.unwrap();
        let epoch = sync.capture_config_epoch(&session).unwrap();
        let before = sync
            .protocol
            .legacy_snapshot(&mock.origin, "cutover-user")
            .unwrap()
            .unwrap();
        let preview = sync.preview_v2_cutover(&session, &[]).unwrap();
        let lease = sync.protocol.try_cutover().unwrap();
        lease
            .prepare(&preview, &mock.origin, "cutover-user", &[])
            .unwrap();
        assert!(matches!(
            sync.set_enabled(false),
            Err(SyncCoordError::Protocol(ProtocolFenceError::Busy))
        ));
        let workspace = crate::WorkspaceCoordinator::open(
            dir.path().join("a-sync"),
            mock.origin.clone(),
            "cutover-user".into(),
        )
        .unwrap();
        if finish {
            workspace.bootstrap_reviewed(&preview).unwrap();
            lease
                .finish(&preview, &mock.origin, "cutover-user")
                .unwrap();
        }
        let state = workspace.snapshot().unwrap().state;
        drop(lease);
        assert!(!sync.set_enabled(false).unwrap().enabled);
        assert!(!sync.is_config_epoch_current(&epoch, &session));
        let after = sync
            .protocol
            .legacy_snapshot(&mock.origin, "cutover-user")
            .unwrap()
            .unwrap();
        assert_eq!(before.generation, after.generation);
        assert_eq!(before.state, after.state);
        assert_eq!(state, workspace.snapshot().unwrap().state);
        assert!(matches!(
            sync.protocol
                .try_v1()
                .unwrap()
                .ensure_v1(&mock.origin, "cutover-user"),
            Err(ProtocolFenceError::NotV1)
        ));
        assert_eq!(
            sync.protocol.try_v2(&mock.origin, "cutover-user").is_ok(),
            finish
        );
        assert!(sync.set_enabled(true).is_err());
        mock.stop();
    }
}

#[tokio::test]
async fn guarded_cutover_resumes_interrupted_durable_steps_and_retries_once() {
    use crate::CutoverExecution;
    let dir = temp_dir("guarded-cutover-restart");
    let mock = MockSync::start("cutover-user").await;
    let (auth, sync) = coordinator(&dir, &mock, "a", Arc::new(MemoryTokenStore::new()));
    login(&auth, "cutover-resume").await;
    sync.record_local_change("acme.plugin", "1.0.0", false)
        .unwrap();
    let session = auth.session().await.unwrap();
    let source = vec![PluginSelection {
        schema_version: 1,
        plugin_id: "acme.plugin".into(),
        version: "1.0.0".into(),
        enabled: true,
    }];
    let review = sync.guarded_cutover_review(&session, &source).unwrap();
    let legacy_before = sync
        .protocol
        .legacy_snapshot(&mock.origin, "cutover-user")
        .unwrap()
        .unwrap();
    let mut changed = source.clone();
    changed[0].enabled = false;
    assert!(sync.execute_guarded_cutover(&review, &changed).is_err());
    let v1 = sync.protocol.try_v1().unwrap();
    assert!(v1.ensure_v1(&mock.origin, "cutover-user").is_ok());
    assert!(matches!(
        sync.execute_guarded_cutover(&review, &source),
        Err(SyncCoordError::Protocol(ProtocolFenceError::Busy))
    ));
    drop(v1);
    assert!(sync
        .execute_guarded_cutover_with_hooks(
            &review,
            &source,
            || Err(SyncCoordError::Local("interrupt after prepare".into())),
            || Ok(())
        )
        .is_err());
    assert!(matches!(
        sync.protocol
            .try_v1()
            .unwrap()
            .ensure_v1(&mock.origin, "cutover-user"),
        Err(ProtocolFenceError::NotV1)
    ));
    assert!(sync.protocol.try_v2(&mock.origin, "cutover-user").is_err());
    // A new host/session must explicitly reconstruct and re-review the same
    // durable inputs; no in-memory approval survives this restart.
    drop(review);
    drop(session);
    drop(sync);
    drop(auth);
    let auth = CloudAuth::new(
        Some(mock.origin.clone()),
        dir.path().join("restarted-account.json"),
        Arc::new(MemoryTokenStore::new()),
    );
    login(&auth, "cutover-restarted").await;
    let session = auth.session().await.unwrap();
    let sync = SyncCoordinator::new(auth.clone(), dir.path().join("a-sync")).unwrap();
    assert!(sync.guarded_cutover_review(&session, &changed).is_err());
    let review = sync.guarded_cutover_review(&session, &source).unwrap();
    assert!(sync
        .execute_guarded_cutover_with_hooks(
            &review,
            &source,
            || Ok(()),
            || Err(SyncCoordError::Local("interrupt after bootstrap".into()))
        )
        .is_err());
    let workspace = crate::WorkspaceCoordinator::open(
        dir.path().join("a-sync"),
        mock.origin.clone(),
        "cutover-user".into(),
    )
    .unwrap();
    let frozen = workspace.snapshot().unwrap();
    assert!(frozen.state.bootstrap_complete);
    assert_eq!(frozen.state.cursor, 0);
    // The review is coordinator-bound and cannot be transferred to a fresh
    // coordinator; reconstruction again leaves staged values untouched.
    let restarted = SyncCoordinator::new(auth.clone(), dir.path().join("a-sync")).unwrap();
    assert!(matches!(
        restarted.execute_guarded_cutover(&review, &source),
        Err(SyncCoordError::StaleReview)
    ));
    let review = restarted.guarded_cutover_review(&session, &source).unwrap();
    let sync = restarted;
    struct Source<'a> {
        selections: &'a [PluginSelection],
        calls: std::cell::Cell<usize>,
    }
    impl crate::CutoverSource for Source<'_> {
        fn with_guarded_source<T>(
            &self,
            operation: impl FnOnce(
                &[PluginSelection],
                &[crate::V1CutoverReceipt],
            ) -> Result<T, SyncCoordError>,
        ) -> Result<T, SyncCoordError> {
            self.calls.set(self.calls.get() + 1);
            operation(self.selections, &[])
        }
    }
    let adapter = Source {
        selections: &source,
        calls: std::cell::Cell::new(0),
    };
    assert_eq!(
        sync.execute_cutover_with_source(&review, &adapter).unwrap(),
        CutoverExecution::Completed
    );
    assert_eq!(adapter.calls.get(), 1);
    assert_eq!(workspace.snapshot().unwrap().state, frozen.state);
    assert_eq!(
        sync.execute_guarded_cutover(&review, &source).unwrap(),
        CutoverExecution::AlreadyCompleted
    );
    assert!(sync.protocol.try_v2(&mock.origin, "cutover-user").is_ok());
    let legacy_after = sync
        .protocol
        .legacy_snapshot(&mock.origin, "cutover-user")
        .unwrap()
        .unwrap();
    assert_eq!(legacy_before.generation, legacy_after.generation);
    assert_eq!(legacy_before.state, legacy_after.state);
    assert!(mock.inner.lock().unwrap().records.is_empty());
    mock.stop();
}

#[tokio::test]
async fn marked_cutover_binds_receipts_and_resumes_as_conflicts_after_restart() {
    use crate::{CutoverExecution, CutoverSource, V1CutoverReceipt};
    let dir = temp_dir("marked-cutover-receipts");
    let mock = MockSync::start("cutover-user").await;
    let (auth, sync) = coordinator(&dir, &mock, "a", Arc::new(MemoryTokenStore::new()));
    login(&auth, "marked-cutover").await;
    sync.record_local_change("acme.plugin", "1.0.0", false)
        .unwrap();
    let session = auth.session().await.unwrap();
    let legacy = sync
        .protocol
        .legacy_snapshot(&mock.origin, "cutover-user")
        .unwrap()
        .unwrap();
    let pending = legacy.state.entries["acme.plugin"].pending.clone().unwrap();
    let receipt = V1CutoverReceipt::new(
        "acme.plugin".into(),
        1,
        sync.read_config().generation,
        "a".repeat(64),
        pending,
    )
    .unwrap();
    let source = vec![PluginSelection {
        schema_version: 1,
        plugin_id: "acme.plugin".into(),
        version: "1.0.0".into(),
        enabled: false,
    }];
    assert!(sync
        .guarded_marked_cutover_review(&session, &source, std::slice::from_ref(&receipt))
        .is_err());
    let marker = sync.protocol.try_cutover().unwrap();
    marker
        .require_product_outbox(&mock.origin, "cutover-user")
        .unwrap();
    drop(marker);
    assert!(sync.guarded_cutover_review(&session, &source).is_err());
    assert!(sync
        .guarded_marked_cutover_review(&session, &source, &[])
        .is_err());
    let review = sync
        .guarded_marked_cutover_review(&session, &source, std::slice::from_ref(&receipt))
        .unwrap();
    assert_eq!(
        review.preview().entries()[0]
            .pending
            .as_ref()
            .unwrap()
            .status,
        cloud_client::WorkspacePendingStatus::Conflict
    );
    let marker_path = fs::read_dir(dir.path().join("a-sync"))
        .unwrap()
        .map(|entry| entry.unwrap().path())
        .find(|path| {
            path.file_name()
                .unwrap()
                .to_string_lossy()
                .starts_with("v1-product-outbox-")
        })
        .unwrap();
    let marker_bytes = fs::read(&marker_path).unwrap();
    let marker_permissions = fs::metadata(&marker_path).unwrap().permissions();
    fs::remove_file(&marker_path).unwrap();
    assert!(sync.execute_guarded_cutover(&review, &source).is_err());
    sync.protocol
        .try_v1()
        .unwrap()
        .ensure_v1(&mock.origin, "cutover-user")
        .unwrap();
    fs::write(&marker_path, &marker_bytes).unwrap();
    fs::set_permissions(&marker_path, marker_permissions.clone()).unwrap();
    assert!(sync
        .execute_guarded_cutover_with_hooks(
            &review,
            &source,
            || Err(SyncCoordError::Local("crash after prepare".into())),
            || Ok(())
        )
        .is_err());
    let restarted = SyncCoordinator::new(auth.clone(), dir.path().join("a-sync")).unwrap();
    fs::remove_file(&marker_path).unwrap();
    assert!(restarted
        .guarded_marked_cutover_review(&session, &source, std::slice::from_ref(&receipt))
        .is_err());
    fs::write(&marker_path, &marker_bytes).unwrap();
    fs::set_permissions(&marker_path, marker_permissions).unwrap();
    let mut different = receipt.pending().clone();
    different.base_revision = Some(42);
    let changed = V1CutoverReceipt::new(
        "acme.plugin".into(),
        1,
        sync.read_config().generation,
        "a".repeat(64),
        different,
    )
    .unwrap();
    assert!(restarted
        .guarded_marked_cutover_review(&session, &source, &[changed])
        .is_err());
    // Identical edits must not let a changed source generation or runtime
    // witness masquerade as the review persisted before the interruption.
    for (generation, runtime) in [(2, "a"), (1, "b")] {
        let altered = V1CutoverReceipt::new(
            "acme.plugin".into(),
            generation,
            sync.read_config().generation,
            runtime.repeat(64),
            receipt.pending().clone(),
        )
        .unwrap();
        assert!(restarted
            .guarded_marked_cutover_review(&session, &source, &[altered])
            .is_err());
    }
    let review = restarted
        .guarded_marked_cutover_review(&session, &source, std::slice::from_ref(&receipt))
        .unwrap();
    struct Source<'a> {
        selections: &'a [PluginSelection],
        receipts: &'a [V1CutoverReceipt],
    }
    impl CutoverSource for Source<'_> {
        fn with_guarded_source<T>(
            &self,
            operation: impl FnOnce(&[PluginSelection], &[V1CutoverReceipt]) -> Result<T, SyncCoordError>,
        ) -> Result<T, SyncCoordError> {
            operation(self.selections, self.receipts)
        }
    }
    let none = Source {
        selections: &source,
        receipts: &[],
    };
    assert!(matches!(
        restarted.execute_cutover_with_source(&review, &none),
        Err(SyncCoordError::StaleReview)
    ));
    let receipts = [receipt];
    let checked = Source {
        selections: &source,
        receipts: &receipts,
    };
    assert_eq!(
        restarted
            .execute_cutover_and_scope_consent_with_source(&review, &checked)
            .unwrap(),
        CutoverExecution::Completed
    );
    assert!(restarted.capture_v2_config_epoch(&session).is_some());
    let scoped_generation = restarted.read_config().generation;
    assert_eq!(
        restarted
            .execute_cutover_and_scope_consent_with_source(&review, &checked)
            .unwrap(),
        CutoverExecution::AlreadyCompleted
    );
    assert_eq!(restarted.read_config().generation, scoped_generation);
    assert!(matches!(
        restarted
            .with_product_local_edit(|context| context)
            .unwrap(),
        crate::ProductLocalEditContext::V2(Some(_))
    ));
    assert_selection_conflict_blocks_push(&dir, &mock);
    let after = restarted
        .protocol
        .legacy_snapshot(&mock.origin, "cutover-user")
        .unwrap()
        .unwrap();
    assert_eq!(legacy.generation, after.generation);
    assert_eq!(legacy.state, after.state);
    assert!(mock.inner.lock().unwrap().records.is_empty());
    mock.stop();
}

#[tokio::test]
async fn guarded_cutover_refuses_stale_consent_or_replaced_session() {
    let dir = temp_dir("guarded-cutover-stale");
    let mock = MockSync::start("cutover-user").await;
    let (auth, sync) = coordinator(&dir, &mock, "a", Arc::new(MemoryTokenStore::new()));
    login(&auth, "old-session").await;
    let session = auth.session().await.unwrap();
    let review = sync.guarded_cutover_review(&session, &[]).unwrap();
    sync.set_enabled(false).unwrap();
    sync.set_enabled(true).unwrap();
    assert!(matches!(
        sync.execute_guarded_cutover(&review, &[]),
        Err(SyncCoordError::StaleReview)
    ));
    let review = sync.guarded_cutover_review(&session, &[]).unwrap();
    auth.logout().await.unwrap();
    login(&auth, "new-session").await;
    assert!(matches!(
        sync.execute_guarded_cutover(&review, &[]),
        Err(SyncCoordError::StaleReview)
    ));
    assert!(sync
        .protocol
        .try_v1()
        .unwrap()
        .ensure_v1(&mock.origin, "cutover-user")
        .is_ok());
    mock.stop();
}

#[tokio::test]
async fn guarded_cutover_never_replaces_a_different_bootstrapped_workspace() {
    let dir = temp_dir("guarded-cutover-bootstrap-conflict");
    let mock = MockSync::start("cutover-user").await;
    let (auth, sync) = coordinator(&dir, &mock, "a", Arc::new(MemoryTokenStore::new()));
    login(&auth, "bootstrap-conflict").await;
    let session = auth.session().await.unwrap();
    let source = vec![PluginSelection {
        schema_version: 1,
        plugin_id: "acme.plugin".into(),
        version: "1.0.0".into(),
        enabled: true,
    }];
    let review = sync.guarded_cutover_review(&session, &source).unwrap();
    let mut different = source.clone();
    different[0].enabled = false;
    let workspace = crate::WorkspaceCoordinator::open(
        dir.path().join("a-sync"),
        mock.origin.clone(),
        "cutover-user".into(),
    )
    .unwrap();
    workspace.bootstrap(&different, None).unwrap();
    let existing = workspace.snapshot().unwrap();
    assert!(matches!(
        sync.execute_guarded_cutover(&review, &source),
        Err(SyncCoordError::Protocol(ProtocolFenceError::StaleCutover))
    ));
    let after = workspace.snapshot().unwrap();
    assert_eq!(existing.generation, after.generation);
    assert_eq!(existing.state, after.state);
    assert!(sync.protocol.try_v2(&mock.origin, "cutover-user").is_err());
    assert!(sync
        .protocol
        .try_v1()
        .unwrap()
        .ensure_v1(&mock.origin, "cutover-user")
        .is_ok());
    mock.stop();
}

#[tokio::test]
async fn incomplete_workspace_pending_edits_survive_cutover_preflight_and_bootstrap() {
    for existing_key in ["acme.plugin", "other.plugin"] {
        let dir = temp_dir("cutover-unfinished-workspace");
        let mock = MockSync::start("cutover-user").await;
        let (auth, sync) = coordinator(&dir, &mock, "a", Arc::new(MemoryTokenStore::new()));
        login(&auth, "unfinished-workspace").await;
        let session = auth.session().await.unwrap();
        let source = vec![PluginSelection {
            schema_version: 1,
            plugin_id: "acme.plugin".into(),
            version: "1.0.0".into(),
            enabled: true,
        }];
        let review = sync.guarded_cutover_review(&session, &source).unwrap();
        let root = dir.path().join("a-sync");
        let store =
            cloud_client::WorkspaceStore::open(&root, mock.origin.clone(), "cutover-user").unwrap();
        let mut unfinished =
            cloud_client::WorkspaceState::new(mock.origin.clone(), "cutover-user".into()).unwrap();
        let key = cloud_client::WorkspaceKey::new("plugin-selections", existing_key).unwrap();
        let value = PluginSelection {
            schema_version: 1,
            plugin_id: existing_key.into(),
            version: "1.0.0".into(),
            enabled: false,
        };
        unfinished
            .stage(
                key,
                cloud_client::WorkspaceEdit::Put(serde_json::to_value(value).unwrap()),
            )
            .unwrap();
        let saved = store.save(None, &unfinished).unwrap();
        let partition = std::fs::read_dir(root.join("workspace-v2"))
            .unwrap()
            .next()
            .unwrap()
            .unwrap()
            .path();
        let path = partition.join("workspace-state.json");
        let original_bytes = std::fs::read(&path).unwrap();
        let workspace =
            crate::WorkspaceCoordinator::open(&root, mock.origin.clone(), "cutover-user".into())
                .unwrap();
        assert!(matches!(
            workspace.bootstrap(&source, None),
            Err(crate::WorkspaceCoordError::BootstrapNeedsReview)
        ));
        assert!(sync.execute_guarded_cutover(&review, &source).is_err());
        let after = workspace.snapshot().unwrap();
        assert_eq!(after.generation, saved.generation);
        assert_eq!(after.state, saved.state);
        assert_eq!(std::fs::read(&path).unwrap(), original_bytes);
        assert!(sync
            .protocol
            .try_v1()
            .unwrap()
            .ensure_v1(&mock.origin, "cutover-user")
            .is_ok());
        mock.stop();
    }
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn guarded_cutover_linearizes_before_queued_logout_and_blocks_opt_out() {
    use crate::CutoverExecution;
    let dir = temp_dir("guarded-cutover-logout");
    let mock = MockSync::start("cutover-user").await;
    let (auth, sync) = coordinator(&dir, &mock, "a", Arc::new(MemoryTokenStore::new()));
    login(&auth, "cutover-logout").await;
    let session = auth.session().await.unwrap();
    let review = Arc::new(sync.guarded_cutover_review(&session, &[]).unwrap());
    let (ready_tx, ready_rx) = tokio::sync::oneshot::channel();
    let (release_tx, release_rx) = std::sync::mpsc::channel();
    let worker_sync = sync.clone();
    let worker_review = review.clone();
    let worker = tokio::task::spawn_blocking(move || {
        worker_sync.execute_guarded_cutover_with_hooks(
            &worker_review,
            &[],
            || {
                ready_tx.send(()).unwrap();
                release_rx.recv().unwrap();
                Ok(())
            },
            || Ok(()),
        )
    });
    tokio::time::timeout(Duration::from_secs(3), ready_rx)
        .await
        .unwrap()
        .unwrap();
    assert!(matches!(
        sync.set_enabled(false),
        Err(SyncCoordError::Protocol(ProtocolFenceError::Busy))
    ));
    let logout_auth = auth.clone();
    let logout = tokio::spawn(async move { logout_auth.logout().await });
    tokio::time::timeout(Duration::from_secs(3), async {
        while auth.try_session_snapshot().is_ok() {
            tokio::task::yield_now().await;
        }
    })
    .await
    .unwrap();
    assert!(!logout.is_finished());
    tokio::time::timeout(Duration::from_secs(1), auth.status())
        .await
        .unwrap();
    release_tx.send(()).unwrap();
    assert_eq!(worker.await.unwrap().unwrap(), CutoverExecution::Completed);
    logout.await.unwrap().unwrap();
    assert!(matches!(
        sync.execute_guarded_cutover(&review, &[]),
        Err(SyncCoordError::StaleReview)
    ));
    assert!(sync.guarded_cutover_review(&session, &[]).is_err());
    assert!(sync.protocol.try_v2(&mock.origin, "cutover-user").is_ok());
    mock.stop();
}

#[tokio::test]
async fn consent_identity_never_reuses_legacy_epoch_after_config_loss_or_corruption() {
    let dir = temp_dir("v1-consent-identity");
    let mock = MockSync::start("v1-user").await;
    let (auth, sync) = coordinator(&dir, &mock, "a", Arc::new(MemoryTokenStore::new()));
    login(&auth, "consent-identity").await;
    let session = auth.session().await.unwrap();
    // Real pre-migration files remain usable and do not silently rewrite or
    // discard their pending work when read.
    std::fs::write(&sync.config_path, br#"{"enabled":true,"generation":1}"#).unwrap();
    let old = sync.capture_config_epoch(&session).unwrap();
    assert_eq!(sync.read_config().generation, 1);
    std::fs::write(&sync.config_path, b"{corrupt").unwrap();
    assert!(!sync.is_enabled());
    sync.set_enabled(true).unwrap();
    let after_corruption = sync.read_config();
    assert!(after_corruption.generation > u64::MAX.into());
    assert!(!auth
        .with_current_session(&session, || sync.is_config_epoch_current(&old, &session))
        .unwrap());
    let refreshed = sync.capture_config_epoch(&session).unwrap();
    std::fs::remove_file(&sync.config_path).unwrap();
    sync.set_enabled(true).unwrap();
    let after_loss = sync.read_config();
    assert!(after_loss.generation > u64::MAX.into());
    assert_ne!(after_loss.generation, after_corruption.generation);
    assert!(!auth
        .with_current_session(&session, || sync
            .is_config_epoch_current(&refreshed, &session))
        .unwrap());
    mock.stop();
}
