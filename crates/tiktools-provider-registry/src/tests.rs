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
    assert_eq!(registry.resolve(ID).unwrap().executable, bundled_executable);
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

    registry.sync_state_parent = |_| Err(io::Error::other("directory sync failed"));
    let rolled_back = registry.rollback(ID).unwrap();
    assert!(rolled_back.durability_warning.is_some());
    assert_eq!(
        rolled_back.manifest.unwrap().version,
        "1.0.0".parse().unwrap()
    );
    assert_eq!(registry.resolve(ID).unwrap().executable, first);
    assert!(second.exists());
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
    let bundled_executable = fixture(&bundle.join(ID), "1.0.0");
    let registry = ProviderRegistry::new(temp.path().join("state"), Some(bundle));
    assert!(
        install(&registry, "2.0.0", BINARY)
            .unwrap()
            .rollback_available
    );
    let selected = registry.resolve(ID).unwrap().executable;

    fs::set_permissions(bundled_executable, fs::Permissions::from_mode(0o600)).unwrap();
    assert!(!registry.list().unwrap()[0].rollback_available);
    assert!(matches!(
        registry.rollback(ID),
        Err(RegistryError::NotExecutable(_))
    ));
    assert_eq!(registry.resolve(ID).unwrap().executable, selected);
}
