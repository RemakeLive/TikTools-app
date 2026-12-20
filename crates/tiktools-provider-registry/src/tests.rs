use std::sync::{Arc, Barrier};

use ring::signature::{Ed25519KeyPair, KeyPair};

use super::*;

const ID: &str = "org.remakelive.tiktok";
const BINARY: &[u8] = b"provider executable";

fn manifest(version: &str, binary: Option<&[u8]>) -> ProviderManifest {
    ProviderManifest {
        schema_version: SCHEMA_VERSION,
        id: ID.to_owned(),
        name: "TikTok LIVE".to_owned(),
        version: version.parse().unwrap(),
        protocol: PROTOCOL_VERSION,
        executable: "tiktools-provider-tiktok".to_owned(),
        target: binary.map(|_| current_target()),
        sha256: binary.map(digest),
        capabilities: vec!["live.ingest".to_owned()],
        authentication: vec!["guest".to_owned()],
    }
}

fn fixture(root: &Path, version: &str) -> PathBuf {
    let manifest = manifest(version, None);
    fs::create_dir_all(root).unwrap();
    fs::write(
        root.join(MANIFEST_NAME),
        serde_json::to_vec(&manifest).unwrap(),
    )
    .unwrap();
    let executable = root.join(manifest.executable_filename());
    fs::write(&executable, BINARY).unwrap();
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        fs::set_permissions(&executable, fs::Permissions::from_mode(0o700)).unwrap();
    }
    executable.canonicalize().unwrap()
}

fn key_pair() -> Ed25519KeyPair {
    Ed25519KeyPair::from_seed_unchecked(&[83; 32]).unwrap()
}

fn install(
    registry: &ProviderRegistry,
    version: &str,
    artifact: &[u8],
) -> Result<ProviderEntry, RegistryError> {
    let manifest = serde_json::to_vec(&manifest(version, Some(artifact))).unwrap();
    let key = key_pair();
    registry.install(
        &manifest,
        artifact,
        key.sign(&manifest).as_ref(),
        key.public_key().as_ref().try_into().unwrap(),
    )
}

#[test]
fn inventory_retains_removable_sources_when_packages_break() {
    let temp = tempfile::tempdir().unwrap();
    let registry = ProviderRegistry::new(temp.path().join("state"), None);
    let local = temp.path().join("local");
    fixture(&local, "1.0.0");
    registry.link(&local).unwrap();
    fs::remove_dir_all(&local).unwrap();
    let entry = registry.list().unwrap().remove(0);
    assert_eq!(entry.source, Some(ProviderSource::Local));
    assert!(entry.error.is_some());
    registry.remove(ID).unwrap();

    install(&registry, "1.0.0", BINARY).unwrap();
    fs::remove_dir_all(registry.releases(ID)).unwrap();
    let entry = registry.list().unwrap().remove(0);
    assert_eq!(entry.source, Some(ProviderSource::Installed));
    assert!(entry.error.is_some());
    registry.remove(ID).unwrap();
    assert!(registry.list().unwrap().is_empty());
}

#[test]
fn development_override_and_disabled_state_persist_across_instances() {
    let temp = tempfile::tempdir().unwrap();
    let state = temp.path().join("state");
    let bundled = temp.path().join("bundled");
    let bundled_executable = fixture(&bundled.join(ID), "1.0.0");
    let registry = ProviderRegistry::new(&state, Some(bundled.clone()));
    assert_eq!(
        registry.list().unwrap()[0].source,
        Some(ProviderSource::Bundled)
    );
    assert!(!state.exists());
    assert_eq!(registry.resolve(ID).unwrap().executable, bundled_executable);

    let local = temp.path().join("dev").join("provider");
    let local_executable = fixture(&local, "9.0.0");
    registry.link(&local).unwrap();
    assert_eq!(registry.resolve(ID).unwrap().executable, local_executable);
    registry.set_enabled(ID, false).unwrap();

    let registry = ProviderRegistry::new(&state, Some(bundled));
    assert!(!registry.list().unwrap()[0].enabled);
    assert!(matches!(
        registry.resolve(ID),
        Err(RegistryError::Disabled(_))
    ));
    registry.set_enabled(ID, true).unwrap();
    registry.unlink(ID).unwrap();
    assert_eq!(registry.resolve(ID).unwrap().executable, bundled_executable);
}

#[test]
fn signed_install_update_rollback_and_remove() {
    let temp = tempfile::tempdir().unwrap();
    let bundled = temp.path().join("bundled");
    let bundled_executable = fixture(&bundled.join(ID), "1.0.0");
    let registry = ProviderRegistry::new(temp.path().join("state"), Some(bundled));
    let installed = install(&registry, "2.0.0", BINARY).unwrap();
    assert_eq!(installed.source, Some(ProviderSource::Installed));
    assert!(installed.rollback_available);
    registry.rollback(ID).unwrap();
    let pinned_bundle = registry.resolve(ID).unwrap();
    assert_ne!(pinned_bundle.executable, bundled_executable);
    assert_eq!(pinned_bundle.source, ProviderSource::Bundled);
    assert_eq!(fs::read(&pinned_bundle.executable).unwrap(), BINARY);
    registry.rollback(ID).unwrap();
    let previous = registry.resolve(ID).unwrap().executable;
    assert!(
        install(&registry, "3.0.0", b"updated executable")
            .unwrap()
            .rollback_available
    );
    let current = registry.resolve(ID).unwrap().executable;
    assert_eq!(fs::read(&current).unwrap(), b"updated executable");

    registry.rollback(ID).unwrap();
    assert_eq!(registry.resolve(ID).unwrap().executable, previous);
    registry.rollback(ID).unwrap();
    assert_eq!(registry.resolve(ID).unwrap().executable, current);
    registry.remove(ID).unwrap();
    assert_eq!(registry.resolve(ID).unwrap().executable, bundled_executable);
    assert!(!previous.exists());
    assert!(!current.exists());
}

#[test]
fn signature_and_hash_failures_preserve_previous_installed_executable() {
    let temp = tempfile::tempdir().unwrap();
    let registry = ProviderRegistry::new(temp.path(), None);
    install(&registry, "1.0.0", BINARY).unwrap();
    let initial = registry.resolve(ID).unwrap().executable;

    let update = serde_json::to_vec(&manifest("2.0.0", Some(BINARY))).unwrap();
    let key = key_pair();
    let signature = key.sign(&update);
    let public_key = key.public_key().as_ref().try_into().unwrap();
    assert!(matches!(
        registry.install(&update, BINARY, &[0; 64], public_key),
        Err(RegistryError::SignatureMismatch)
    ));
    assert!(matches!(
        registry.install(&update, b"tampered", signature.as_ref(), public_key),
        Err(RegistryError::ChecksumMismatch)
    ));
    assert_eq!(registry.resolve(ID).unwrap().executable, initial);

    fs::write(initial, b"tampered on disk").unwrap();
    assert!(matches!(
        registry.resolve(ID),
        Err(RegistryError::ChecksumMismatch)
    ));
}

#[test]
fn manifest_rejects_path_and_platform_confusion() {
    let mut provider = manifest("1.0.0", None);
    for executable in [
        "../tool",
        "C:tool",
        "tool:stream",
        "AUX",
        "tool.",
        "PROVIDER.JSON",
        "/abs",
    ] {
        provider.executable = executable.to_owned();
        assert!(matches!(
            ProviderManifest::parse(&serde_json::to_vec(&provider).unwrap()),
            Err(RegistryError::InvalidManifest(_))
        ));
    }
    provider.executable = "provider".to_owned();
    provider.target = Some("unknown-architecture".to_owned());
    assert!(matches!(
        ProviderManifest::parse(&serde_json::to_vec(&provider).unwrap()),
        Err(RegistryError::WrongTarget { .. })
    ));
    for id in [
        ".",
        "..",
        "../other",
        "C:other",
        "COM1.name",
        "uppercase.TikTok",
    ] {
        assert!(matches!(validate_id(id), Err(RegistryError::InvalidId(_))));
    }
}

#[test]
fn malformed_override_is_visible_and_does_not_launch_bundle() {
    let temp = tempfile::tempdir().unwrap();
    let bundled = temp.path().join("bundled");
    fixture(&bundled.join(ID), "1.0.0");
    let registry = ProviderRegistry::new(temp.path().join("state"), Some(bundled));
    let local = temp.path().join("local");
    let executable = fixture(&local, "9.0.0");
    registry.link(&local).unwrap();
    fs::remove_file(executable).unwrap();
    assert!(registry.list().unwrap()[0].error.is_some());
    assert!(matches!(
        registry.resolve(ID),
        Err(RegistryError::Io { .. })
    ));
}

#[cfg(unix)]
#[test]
fn package_executable_cannot_be_a_symlink_outside_the_package() {
    use std::os::unix::fs::symlink;

    let temp = tempfile::tempdir().unwrap();
    let local = temp.path().join("local");
    let executable = fixture(&local, "1.0.0");
    let outside = temp.path().join("outside");
    fs::write(&outside, BINARY).unwrap();
    fs::remove_file(&executable).unwrap();
    symlink(outside, executable).unwrap();
    let registry = ProviderRegistry::new(temp.path().join("state"), None);
    assert!(matches!(
        registry.link(&local),
        Err(RegistryError::InvalidFile(_))
    ));
}

#[test]
fn registry_edits_serialize_across_instances() {
    let temp = tempfile::tempdir().unwrap();
    let root = temp.path().join("state");
    let fixtures: Vec<_> = (0..8)
        .map(|index| {
            let path = temp.path().join(index.to_string());
            let executable = fixture(&path, "1.0.0");
            let mut manifest = manifest("1.0.0", None);
            manifest.id = format!("provider-{index}");
            fs::write(
                path.join(MANIFEST_NAME),
                serde_json::to_vec(&manifest).unwrap(),
            )
            .unwrap();
            (path, executable, manifest.id)
        })
        .collect();
    let barrier = Arc::new(Barrier::new(fixtures.len() + 1));
    std::thread::scope(|scope| {
        for (path, executable, id) in fixtures {
            let barrier = Arc::clone(&barrier);
            let root = root.clone();
            scope.spawn(move || {
                let registry = ProviderRegistry::new(root, None);
                barrier.wait();
                registry.link(&path).unwrap();
                assert_eq!(registry.resolve(&id).unwrap().executable, executable);
            });
        }
        barrier.wait();
    });
    assert_eq!(ProviderRegistry::new(root, None).list().unwrap().len(), 8);
}

#[test]
fn update_requires_an_installed_or_bundled_provider() {
    let temp = tempfile::tempdir().unwrap();
    let registry = ProviderRegistry::new(temp.path(), None);
    let manifest = serde_json::to_vec(&manifest("2.0.0", Some(BINARY))).unwrap();
    let key = key_pair();
    let signature = key.sign(&manifest);
    let public_key = key.public_key().as_ref().try_into().unwrap();
    assert!(matches!(
        registry.update(&manifest, BINARY, signature.as_ref(), public_key),
        Err(RegistryError::NotFound(_))
    ));
    install(&registry, "1.0.0", BINARY).unwrap();
    assert!(
        registry
            .update(&manifest, BINARY, signature.as_ref(), public_key)
            .unwrap()
            .rollback_available
    );
}

#[test]
fn launch_guard_holds_selection_against_edits_and_rejects_disabled_providers() {
    let temp = tempfile::tempdir().unwrap();
    let registry = ProviderRegistry::new(temp.path(), None);
    install(&registry, "1.0.0", BINARY).unwrap();
    let lock_path = temp.path().join("registry.lock");
    let selected = registry
        .with_resolved(ID, |provider| {
            let competing_edit = OpenOptions::new()
                .read(true)
                .write(true)
                .open(&lock_path)
                .unwrap();
            assert!(matches!(
                competing_edit.try_lock(),
                Err(fs::TryLockError::WouldBlock)
            ));
            assert_eq!(fs::read(&provider.executable).unwrap(), BINARY);
            provider.executable
        })
        .unwrap();

    registry.set_enabled(ID, false).unwrap();
    assert!(matches!(
        registry.with_resolved::<()>(ID, |_| panic!("disabled provider must not launch")),
        Err(RegistryError::Disabled(_))
    ));
    registry.remove(ID).unwrap();
    assert!(!selected.exists());
}

#[test]
fn remove_can_finish_cleanup_after_deselecting_the_provider() {
    let temp = tempfile::tempdir().unwrap();
    let registry = ProviderRegistry::new(temp.path(), None);
    install(&registry, "1.0.0", BINARY).unwrap();
    let executable = registry.resolve(ID).unwrap().executable;

    let failed = registry.remove_with(ID, |_| {
        Err(io::Error::new(
            io::ErrorKind::PermissionDenied,
            "executable still in use",
        ))
    });
    assert!(matches!(
        failed,
        Err(RegistryError::CleanupIncomplete { .. })
    ));
    assert!(matches!(
        registry.resolve(ID),
        Err(RegistryError::NotFound(_))
    ));
    assert!(executable.is_file());

    registry.remove(ID).unwrap();
    assert!(!executable.exists());
    assert!(!registry.releases(ID).exists());
}

#[test]
fn rollback_preserves_visible_selection_when_last_sync_fails() {
    let temp = tempfile::tempdir().unwrap();
    let mut registry = ProviderRegistry::new(temp.path(), None);
    install(&registry, "1.0.0", BINARY).unwrap();
    let first = registry.resolve(ID).unwrap().executable;
    install(&registry, "2.0.0", b"new provider").unwrap();
    let second = registry.resolve(ID).unwrap().executable;

    let unreferenced = registry.releases(ID).join("a".repeat(64));
    fs::create_dir(&unreferenced).unwrap();

    registry.sync_state_parent = |_| Err(io::Error::other("directory sync failed"));
    let rolled_back = registry.rollback(ID).unwrap();
    assert!(rolled_back.durability_warning.is_some());
    assert_eq!(
        rolled_back.manifest.unwrap().version,
        "1.0.0".parse().unwrap()
    );
    assert_eq!(registry.resolve(ID).unwrap().executable, first);
    assert!(second.exists());
    assert!(unreferenced.exists());

    registry.sync_state_parent = fsync_directory;
    registry.set_enabled(ID, true).unwrap();
    assert!(!unreferenced.exists());
}

#[test]
fn reinstall_repairs_the_same_digest_without_losing_link_or_rollback() {
    let temp = tempfile::tempdir().unwrap();
    let registry = ProviderRegistry::new(temp.path().join("state"), None);
    install(&registry, "1.0.0", BINARY).unwrap();
    let previous = registry.resolve(ID).unwrap().executable;
    install(&registry, "2.0.0", b"new provider").unwrap();
    let current = registry.resolve(ID).unwrap().executable;
    fs::write(&current, b"corrupted").unwrap();

    let local = temp.path().join("local");
    let linked = fixture(&local, "9.0.0");
    registry.link(&local).unwrap();
    let repaired = install(&registry, "2.0.0", b"new provider").unwrap();
    assert!(repaired.rollback_available);
    assert_eq!(registry.resolve(ID).unwrap().executable, linked);

    registry.unlink(ID).unwrap();
    assert_eq!(registry.resolve(ID).unwrap().executable, current);
    assert_eq!(fs::read(&current).unwrap(), b"new provider");
    registry.rollback(ID).unwrap();
    assert_eq!(registry.resolve(ID).unwrap().executable, previous);
}

#[test]
fn invalid_bundled_provider_is_neither_an_update_base_nor_a_rollback_target() {
    let temp = tempfile::tempdir().unwrap();
    let bundle = temp.path().join("bundle");
    fixture(&bundle.join(ID), "1.0.0");
    fs::write(bundle.join(ID).join(MANIFEST_NAME), b"invalid").unwrap();
    let registry = ProviderRegistry::new(temp.path().join("state"), Some(bundle));

    let manifest = serde_json::to_vec(&manifest("2.0.0", Some(BINARY))).unwrap();
    let key = key_pair();
    let signature = key.sign(&manifest);
    let public_key = key.public_key().as_ref().try_into().unwrap();
    assert!(matches!(
        registry.update(&manifest, BINARY, signature.as_ref(), public_key),
        Err(RegistryError::NotFound(_))
    ));
    assert!(
        !install(&registry, "2.0.0", BINARY)
            .unwrap()
            .rollback_available
    );
    assert!(matches!(
        registry.rollback(ID),
        Err(RegistryError::NoRollback(_))
    ));
}

#[cfg(unix)]
#[test]
fn rollback_rejects_an_executable_that_lost_its_mode_bits() {
    use std::os::unix::fs::PermissionsExt;

    let temp = tempfile::tempdir().unwrap();
    let bundle = temp.path().join("bundle");
    fixture(&bundle.join(ID), "1.0.0");
    let registry = ProviderRegistry::new(temp.path().join("state"), Some(bundle));
    assert!(
        install(&registry, "2.0.0", BINARY)
            .unwrap()
            .rollback_available
    );
    let selected = registry.resolve(ID).unwrap().executable;

    let state = registry.read_state().unwrap();
    let pinned = registry
        .read_rollback_target(ID, &state.providers[ID])
        .unwrap();
    fs::set_permissions(pinned.executable, fs::Permissions::from_mode(0o600)).unwrap();
    assert!(!registry.list().unwrap()[0].rollback_available);
    assert!(matches!(
        registry.rollback(ID),
        Err(RegistryError::NotExecutable(_))
    ));
    assert_eq!(registry.resolve(ID).unwrap().executable, selected);
}

#[test]
fn offline_rollback_selects_same_artifact_for_other_hosts_and_keeps_the_link() {
    let temp = tempfile::tempdir().unwrap();
    let cli_bundle = temp.path().join("cli-bundle");
    let original = fixture(&cli_bundle.join(ID), "1.0.0");
    let host_bundle = temp.path().join("host-bundle");
    let unrelated = fixture(&host_bundle.join(ID), "7.0.0");
    fs::write(unrelated, b"host bundle").unwrap();

    let state = temp.path().join("profile");
    let cli = ProviderRegistry::new(&state, Some(cli_bundle));
    let host = ProviderRegistry::new(&state, Some(host_bundle));
    let stripped_host = ProviderRegistry::new(&state, None);
    assert!(
        install(&cli, "2.0.0", b"updated provider")
            .unwrap()
            .rollback_available
    );
    fs::remove_file(original).unwrap();

    let local = temp.path().join("local");
    let local_executable = fixture(&local, "9.0.0");
    cli.link(&local).unwrap();
    let updated = cli.inspect(ID).unwrap();
    assert_eq!(updated.source, Some(ProviderSource::Local));
    assert_eq!(updated.selection.unwrap().source, ProviderSource::Installed);

    let result = cli.rollback(ID).unwrap();
    assert_eq!(result.source, Some(ProviderSource::Local));
    assert_eq!(cli.resolve(ID).unwrap().executable, local_executable);
    let selection = result.selection.unwrap();
    assert_eq!(selection.source, ProviderSource::Bundled);
    assert_eq!(
        selection.manifest.unwrap().version,
        "1.0.0".parse().unwrap()
    );
    assert!(selection.release_digest.is_some());

    cli.unlink(ID).unwrap();
    for host in [host, stripped_host] {
        host.with_resolved(ID, |provider| {
            assert_eq!(provider.source, ProviderSource::Bundled);
            assert_eq!(provider.manifest.version, "1.0.0".parse().unwrap());
            assert_eq!(fs::read(provider.executable).unwrap(), BINARY);
        })
        .unwrap();
        assert_eq!(
            host.inspect(ID).unwrap().selection.unwrap().release_digest,
            selection.release_digest
        );
    }
}

#[cfg(unix)]
#[test]
fn update_rollback_available_requires_a_valid_installed_target() {
    use std::os::unix::fs::PermissionsExt;

    let temp = tempfile::tempdir().unwrap();
    let registry = ProviderRegistry::new(temp.path(), None);
    install(&registry, "1.0.0", BINARY).unwrap();
    let older = registry.resolve(ID).unwrap().executable;
    assert!(
        install(&registry, "2.0.0", b"updated provider")
            .unwrap()
            .rollback_available
    );

    fs::set_permissions(older, fs::Permissions::from_mode(0o600)).unwrap();
    assert!(!registry.inspect(ID).unwrap().rollback_available);
    assert!(matches!(
        registry.rollback(ID),
        Err(RegistryError::NotExecutable(_))
    ));
    assert_eq!(
        registry.resolve(ID).unwrap().manifest.version,
        "2.0.0".parse().unwrap()
    );
}

#[cfg(unix)]
#[test]
fn remove_persists_deselection_even_when_releases_cannot_be_inspected() {
    let temp = tempfile::tempdir().unwrap();
    let registry = ProviderRegistry::new(temp.path(), None);
    install(&registry, "1.0.0", BINARY).unwrap();

    // A file in place of a parent directory makes symlink_metadata return
    // NotADirectory. Retain the release to test recoverable cleanup.
    let releases = temp.path().join("releases");
    let relocated = temp.path().join("relocated");
    fs::rename(&releases, &relocated).unwrap();
    fs::write(&releases, b"blocked").unwrap();
    assert!(matches!(
        registry.remove(ID),
        Err(RegistryError::CleanupIncomplete { .. })
    ));
    assert!(matches!(
        registry.resolve(ID),
        Err(RegistryError::NotFound(_))
    ));

    fs::remove_file(&releases).unwrap();
    fs::rename(&relocated, &releases).unwrap();
    registry.remove(ID).unwrap();
    assert!(!registry.releases(ID).exists());
}

#[test]
fn launch_lock_wait_honors_cancellation_and_deadline() {
    use std::cell::Cell;

    let temp = tempfile::tempdir().unwrap();
    let registry = ProviderRegistry::new(temp.path(), None);
    install(&registry, "1.0.0", BINARY).unwrap();
    let _edit_lock = registry.edit_lock().unwrap();
    let polls = Cell::new(0);
    let result = registry.with_resolved_until::<()>(
        ID,
        Instant::now() + Duration::from_secs(5),
        || {
            polls.set(polls.get() + 1);
            polls.get() > 2
        },
        |_| panic!("cancelled launch acquired the lock"),
    );
    assert!(matches!(result, Err(RegistryError::LaunchCancelled)));

    let result = registry.with_resolved_until::<()>(
        ID,
        Instant::now() + Duration::from_millis(20),
        || false,
        |_| panic!("timed-out launch acquired the lock"),
    );
    assert!(matches!(result, Err(RegistryError::LaunchTimedOut)));
}

#[test]
fn inspect_uses_the_verified_artifact_as_the_effective_selection_without_a_link() {
    let temp = tempfile::tempdir().unwrap();
    let registry = ProviderRegistry::new(temp.path().join("state"), None);
    install(&registry, "1.0.0", BINARY).unwrap();
    let installed = registry.resolve(ID).unwrap().executable;
    fs::write(installed, b"wrong digest").unwrap();

    let entry = registry.inspect(ID).unwrap();
    let selection = entry.selection.unwrap();
    assert_eq!(selection.source, ProviderSource::Installed);
    assert!(entry.source.is_none());
    assert!(entry.manifest.is_none() && selection.manifest.is_none());
    assert_eq!(entry.error, selection.error);
    assert_eq!(
        entry.error.unwrap(),
        RegistryError::ChecksumMismatch.to_string()
    );

    let local = temp.path().join("local");
    fixture(&local, "9.0.0");
    registry.link(&local).unwrap();
    let entry = registry.inspect(ID).unwrap();
    assert_eq!(entry.source, Some(ProviderSource::Local));
    assert_eq!(entry.manifest.unwrap().version, "9.0.0".parse().unwrap());
    assert!(entry.error.is_none());
    assert_eq!(
        entry.selection.unwrap().error.unwrap(),
        RegistryError::ChecksumMismatch.to_string()
    );
}

#[test]
fn legacy_rollback_applies_verified_target_when_reverse_target_cannot_be_pinned() {
    let temp = tempfile::tempdir().unwrap();
    let root = temp.path().join("state");
    let registry = ProviderRegistry::new(&root, None);
    install(&registry, "2.0.0", b"previous installed release").unwrap();
    let intended = registry.resolve(ID).unwrap().executable;
    registry
        .edit(|state| {
            let selection = state.providers.get_mut(ID).unwrap();
            selection.previous = selection.installed.take();
            Ok(())
        })
        .unwrap();

    let bundle = temp.path().join("bundle");
    fixture(&bundle.join(ID), "1.0.0");
    let registry = ProviderRegistry::new(&root, Some(bundle));
    let entry = registry
        .rollback_with_outgoing_pin(ID, |outgoing| {
            assert_eq!(outgoing.source, ProviderSource::Bundled);
            Err(io_error(
                &outgoing.executable,
                io::Error::other("staging unavailable"),
            ))
        })
        .unwrap();
    assert_eq!(registry.resolve(ID).unwrap().executable, intended);
    assert_eq!(entry.selection.unwrap().source, ProviderSource::Installed);
    assert!(!entry.rollback_available);
    assert!(entry.durability_warning.is_none());
    let warning = entry.rollback_warning.unwrap();
    assert!(warning.contains("reverse target"));
    assert!(warning.contains("staging unavailable"));
}

#[test]
fn first_offline_install_rechecks_the_confirmed_artifact_before_replacement() {
    let temp = tempfile::tempdir().unwrap();
    let bundle = temp.path().join("bundle");
    let original = fixture(&bundle.join(ID), "1.0.0");
    let registry = ProviderRegistry::new(temp.path().join("state"), Some(bundle));
    let confirm = |choice| registry.clone().offline_install(choice);
    let attempt = |choice| install(&confirm(choice), "2.0.0", b"new version");
    let Err(RegistryError::ConfirmFirstRollback { expected, .. }) = attempt(None) else {
        panic!("expected a bundle confirmation request");
    };
    assert!(valid_digest(&expected));
    assert!(!registry.releases(ID).exists());
    fs::write(&original, b"changed bundle").unwrap();
    assert!(matches!(
        attempt(Some(expected.clone())),
        Err(RegistryError::ConfirmFirstRollback { .. })
    ));
    assert!(!registry.releases(ID).exists());
    fs::write(original, BINARY).unwrap();
    assert!(attempt(Some(expected)).unwrap().rollback_available);
    assert!(matches!(
        attempt(Some("none".into())),
        Err(RegistryError::AlreadyInstalled)
    ));
    assert!(attempt(None).unwrap().rollback_available);

    let empty = ProviderRegistry::new(temp.path().join("empty"), None);
    let missing = empty.clone().offline_install(None);
    assert!(
        matches!(install(&missing, "1.0.0", BINARY), Err(RegistryError::ConfirmFirstRollback { expected, .. }) if expected == "none")
    );
    let confirmed = empty.offline_install(Some("none".into()));
    assert!(
        !install(&confirmed, "1.0.0", BINARY)
            .unwrap()
            .rollback_available
    );
}

#[test]
fn add_directory_requires_profile_trust_and_never_replaces_an_existing_provider() {
    let temp = tempfile::tempdir().unwrap();
    let state = temp.path().join("state");
    let registry = ProviderRegistry::new(&state, None);
    let package = state.join("catalog").join(ID);
    let key = key_pair();
    let manifest = manifest("1.0.0", Some(BINARY));
    let bytes = serde_json::to_vec(&manifest).unwrap();
    fs::create_dir_all(&package).unwrap();
    fs::write(package.join("publisher.txt"), "demo").unwrap();
    fs::write(package.join(MANIFEST_NAME), &bytes).unwrap();
    fs::write(package.join(manifest.executable_filename()), BINARY).unwrap();
    fs::write(package.join("provider.sig"), key.sign(&bytes).as_ref()).unwrap();
    let add = |id| registry.apply_directory(&package, id, InstallMode::Add);
    assert!(add("demo").is_err());
    assert!(registry.catalog().unwrap().is_empty());
    fs::create_dir_all(state.join("trusted-keys")).unwrap();
    fs::write(
        state.join("trusted-keys/demo.pub"),
        key.public_key().as_ref(),
    )
    .unwrap();
    assert!(add("../demo").is_err());
    let item = registry.catalog().unwrap().pop().unwrap();
    assert_eq!(item.id, ID);
    assert!(registry.add_from_catalog(ID, "stale").is_err());
    assert!(registry
        .add_from_catalog("../package", &item.release)
        .is_err());
    assert_eq!(registry.add_from_catalog(ID, &item.release).unwrap().id, ID);
    assert!(matches!(add("demo"), Err(RegistryError::AlreadyInstalled)));
    assert_eq!(item.publisher, "demo");
    registry.set_enabled(ID, false).unwrap();
    registry.remove(ID).unwrap();
    assert!(registry.list().unwrap().is_empty());
    let restored = registry.add_from_catalog(ID, &item.release).unwrap();
    assert!(!restored.enabled);
    assert!(matches!(add("demo"), Err(RegistryError::AlreadyInstalled)));
}

#[test]
fn streamed_and_in_memory_checksums_match_the_million_a_sha256_vector() {
    let expected = "cdc76e5c9914fb9281a1c7e284d73e67f1809a48a497200e046d39ccc7112cd0";
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("provider");
    let mut bytes = vec![b'a'; 1_000_000];
    fs::write(&path, &bytes).unwrap();
    assert_eq!(digest(&bytes), expected);
    verify_file_hash(&path, expected).unwrap();

    // A change in the final partial buffer must invalidate the entire executable.
    bytes[999_999] = b'b';
    fs::write(&path, bytes).unwrap();
    assert!(matches!(
        verify_file_hash(&path, expected),
        Err(RegistryError::ChecksumMismatch)
    ));
}

#[test]
fn official_add_requires_the_exact_signed_release_and_never_replaces_an_existing_package() {
    let dir = tempfile::tempdir().unwrap();
    let registry = ProviderRegistry::new(dir.path(), None);
    let bytes = serde_json::to_vec(&manifest("1.0.0", Some(BINARY))).unwrap();
    let release = digest(&bytes);
    let key = key_pair();
    let public = key.public_key().as_ref().try_into().unwrap();
    let signature = key.sign(&bytes);
    let add = |id, pin, binary: &[u8], sig: &[u8]| {
        registry.add_pinned(id, pin, &bytes, binary, sig, public)
    };
    assert!(add("other", &release, BINARY, signature.as_ref()).is_err());
    assert!(add(ID, "stale", BINARY, signature.as_ref()).is_err());
    assert!(add(ID, &release, b"changed", signature.as_ref()).is_err());
    assert!(add(ID, &release, BINARY, &[0; 64]).is_err());
    assert!(registry.list().unwrap().is_empty());
    add(ID, &release, BINARY, signature.as_ref()).unwrap();
    assert!(matches!(
        add(ID, &release, BINARY, signature.as_ref()),
        Err(RegistryError::AlreadyInstalled)
    ));
}
