use super::*;

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn v1_held_pull_does_not_upload_after_same_account_relogin() {
    let dir = TempDir::new("v1-pull-relogin");
    let mock = MockSync::start("v1-user").await;
    let (auth, sync) = coordinator(&dir, &mock, "a", Arc::new(MemoryTokenStore::new()));
    login(&auth, "v1-before").await;
    let running = start_held_pull(&sync, &mock).await;
    auth.logout().await.unwrap();
    login(&auth, "v1-after").await;
    mock.held_pull.release.notify_one();
    assert!(matches!(
        running.await.unwrap(),
        Err(SyncCoordError::StaleReview)
    ));
    assert!(!mock.inner.lock().unwrap().records.contains_key("acme.held"));
    assert_eq!(sync.status().await.pending, 1);
    let gate = sync.protocol.try_cutover().unwrap();
    assert_eq!(gate.uncertain_uploads(&mock.origin, "v1-user").unwrap(), 0);
    drop(gate);
    mock.stop();
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn v1_logout_after_dispatched_write_preserves_uncertain_marker() {
    let dir = TempDir::new("v1-write-logout");
    let mock = MockSync::start("v1-user").await;
    let (auth, sync) = coordinator(&dir, &mock, "a", Arc::new(MemoryTokenStore::new()));
    login(&auth, "v1-write-before").await;
    sync.record_local_change("acme.held", "1.0.0", true)
        .unwrap();
    let running = hold_write(&mock, &sync).await;
    auth.logout().await.unwrap();
    login(&auth, "v1-write-after").await;
    mock.held_write.release.notify_one();
    assert!(matches!(
        running.await.unwrap(),
        Err(SyncCoordError::StaleReview)
    ));
    assert!(mock.inner.lock().unwrap().records.contains_key("acme.held"));
    assert_eq!(sync.status().await.pending, 1);
    let gate = sync.protocol.try_cutover().unwrap();
    let records = gate.uncertain_details(&mock.origin, "v1-user").unwrap();
    assert_eq!(records.len(), 1);
    assert_eq!(records[0].key(), "acme.held");
    drop(gate);
    mock.stop();
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn v1_changed_config_after_pull_prevents_later_dispatch() {
    let dir = TempDir::new("v1-pull-opt-out");
    let mock = MockSync::start("v1-user").await;
    let (auth, sync) = coordinator(&dir, &mock, "a", Arc::new(MemoryTokenStore::new()));
    login(&auth, "v1-optout").await;
    let running = start_held_pull(&sync, &mock).await;
    assert!(matches!(
        sync.set_enabled(false),
        Err(SyncCoordError::Protocol(crate::ProtocolFenceError::Busy))
    ));
    // Simulate an external noncooperating config writer; the coordinator
    // must still discard the response and avoid a later write.
    let config = sync.read_config();
    sync.write_config(&crate::SyncConfig {
        version: config.version,
        enabled: false,
        generation: config.generation + 1,
        scope: config.scope,
    })
    .unwrap();
    mock.held_pull.release.notify_one();
    assert!(matches!(
        running.await.unwrap(),
        Err(SyncCoordError::StaleReview)
    ));
    assert!(!mock.inner.lock().unwrap().records.contains_key("acme.held"));
    assert!(!sync.is_enabled());
    mock.stop();
}

#[tokio::test]
async fn v1_local_edit_and_epoch_bind_identity_and_consent() {
    let dir = TempDir::new("v1-edit-identity");
    let mock = MockSync::start("v1-user").await;
    let (auth, sync) = coordinator(&dir, &mock, "a", Arc::new(MemoryTokenStore::new()));
    login(&auth, "v1-epoch-before").await;
    let session = auth.session().await.unwrap();
    let epoch = sync.capture_config_epoch(&session).unwrap();
    let context = sync
        .with_v1_local_edit(|context| {
            assert!(matches!(
                sync.set_enabled(false),
                Err(SyncCoordError::Protocol(crate::ProtocolFenceError::Busy))
            ));
            context.unwrap()
        })
        .unwrap();
    assert_eq!(context.origin, mock.origin);
    assert_eq!(context.account_id, "v1-user");
    assert_eq!(context.config_generation, sync.read_config().generation);
    assert!(auth
        .with_current_session(&session, || sync.is_config_epoch_current(&epoch, &session))
        .unwrap());
    auth.logout().await.unwrap();
    login(&auth, "v1-epoch-after").await;
    let new_session = auth.session().await.unwrap();
    assert!(!auth
        .with_current_session(&new_session, || sync
            .is_config_epoch_current(&epoch, &new_session))
        .unwrap());
    mock.stop();
}
