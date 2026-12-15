//! Discovers local, installed and bundled LIVE providers.
//!
//! The registry treats a development link and a bundled directory as locally
//! trusted sources. Downloaded executables are trusted only when an explicitly
//! trusted Ed25519 key signs their manifest and the executable matches its
//! pinned SHA-256 digest. Process isolation and permissions belong to the host.

#![forbid(unsafe_code)]

mod manifest;

use std::collections::{BTreeMap, BTreeSet};
use std::fs::{self, File, OpenOptions};
use std::io::{self, Read, Write};
use std::path::{Path, PathBuf};

use ring::signature;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

pub use manifest::{
    current_target, ProviderManifest, MANIFEST_NAME, PROTOCOL_VERSION, SCHEMA_VERSION,
};
use manifest::{digest, digest_hex, valid_digest, validate_id, MAX_MANIFEST_BYTES};

pub const MAX_EXECUTABLE_BYTES: u64 = 256 * 1024 * 1024;
const MAX_STATE_BYTES: u64 = 4 * 1024 * 1024;
const STATE_NAME: &str = "registry.json";
const STATE_VERSION: u32 = 1;

#[derive(Debug, thiserror::Error)]
pub enum RegistryError {
    #[error("invalid provider ID {0:?}")]
    InvalidId(String),
    #[error("invalid provider manifest: {0}")]
    InvalidManifest(&'static str),
    #[error("unsupported provider schema {schema} or IPC protocol {protocol}")]
    IncompatibleVersion { schema: u32, protocol: u32 },
    #[error("provider target {requested} does not match {current}")]
    WrongTarget { requested: String, current: String },
    #[error("provider {0} is not registered")]
    NotFound(String),
    #[error("provider {0} is disabled")]
    Disabled(String),
    #[error("provider {0} has no previous revision")]
    NoRollback(String),
    #[error("the manifest signature does not match the trusted Ed25519 key")]
    SignatureMismatch,
    #[error("the provider artifact does not match its pinned SHA-256")]
    ChecksumMismatch,
    #[error("invalid provider registry state: {0}")]
    InvalidState(&'static str),
    #[error("invalid or oversized provider file {0:?}")]
    InvalidFile(PathBuf),
    #[error("provider executable has no execute bits at {0:?}")]
    NotExecutable(PathBuf),
    #[error("registry change took effect, but its durability could not be confirmed at {path:?}: {source}")]
    CommitDurabilityUnconfirmed {
        path: PathBuf,
        #[source]
        source: io::Error,
    },
    #[error("provider {id} was deselected, but files remain at {path:?}: {source}. Retry provider remove to finish cleanup")]
    CleanupIncomplete {
        id: String,
        path: PathBuf,
        #[source]
        source: io::Error,
    },
    #[error("provider filesystem error at {path:?}: {source}")]
    Io {
        path: PathBuf,
        #[source]
        source: io::Error,
    },
    #[error("invalid provider JSON: {0}")]
    Json(#[from] serde_json::Error),
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum ProviderSource {
    Local,
    Installed,
    Bundled,
}

#[derive(Debug, Clone)]
pub struct ResolvedProvider {
    pub manifest: ProviderManifest,
    pub executable: PathBuf,
    pub source: ProviderSource,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProviderEntry {
    pub id: String,
    pub enabled: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub source: Option<ProviderSource>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub manifest: Option<ProviderManifest>,
    pub rollback_available: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
    /// Present when an applied rollback could not sync its state directory.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub durability_warning: Option<String>,
}

#[derive(Debug, Clone)]
pub struct ProviderRegistry {
    state_root: PathBuf,
    bundled_root: Option<PathBuf>,
    #[cfg(test)]
    sync_state_parent: fn(&Path) -> io::Result<()>,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct State {
    version: u32,
    providers: BTreeMap<String, Selection>,
}

impl Default for State {
    fn default() -> Self {
        Self {
            version: STATE_VERSION,
            providers: BTreeMap::new(),
        }
    }
}

#[derive(Debug, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct Selection {
    #[serde(default)]
    disabled: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    linked: Option<PathBuf>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    installed: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    previous: Option<String>,
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    previous_bundled: bool,
}

impl Selection {
    fn is_empty(&self) -> bool {
        !self.disabled && self.linked.is_none() && self.installed.is_none() && !self.can_rollback()
    }

    fn can_rollback(&self) -> bool {
        self.previous.is_some() || self.previous_bundled
    }
}

#[derive(Clone, Copy)]
enum InstallMode {
    Install,
    Update,
}

enum LockMode {
    Launch,
    Edit,
}

impl ProviderRegistry {
    /// `bundled_root` contains one directory per provider ID, each with a
    /// `provider.json` and the executable beside it.
    pub fn new(state_root: impl Into<PathBuf>, bundled_root: Option<PathBuf>) -> Self {
        Self {
            state_root: state_root.into(),
            bundled_root,
            #[cfg(test)]
            sync_state_parent: fsync_directory,
        }
    }

    /// List providers and report individual package errors on the corresponding
    /// rows. Inspecting the inventory never creates the user registry.
    pub fn list(&self) -> Result<Vec<ProviderEntry>, RegistryError> {
        let state = self.read_state()?;
        let mut ids: BTreeSet<String> = state.providers.keys().cloned().collect();
        if let Some(root) = &self.bundled_root {
            match fs::read_dir(root) {
                Ok(entries) => {
                    for entry in entries {
                        let entry = entry.map_err(|error| io_error(root, error))?;
                        if !entry
                            .file_type()
                            .map_err(|error| io_error(&entry.path(), error))?
                            .is_dir()
                        {
                            continue;
                        }
                        if let Ok(id) = entry.file_name().into_string() {
                            if validate_id(&id).is_ok() {
                                ids.insert(id);
                            }
                        }
                    }
                }
                Err(error) if error.kind() == io::ErrorKind::NotFound => {}
                Err(error) => return Err(io_error(root, error)),
            }
        }
        Ok(ids
            .into_iter()
            .map(|id| self.describe(&state, &id))
            .collect())
    }

    /// Inspect the chosen executable. An invalid override fails visibly.
    /// Use `with_resolved` when launching so the selection stays protected
    /// through the spawn itself.
    pub fn resolve(&self, id: &str) -> Result<ResolvedProvider, RegistryError> {
        validate_id(id)?;
        let state = self.read_state()?;
        if state
            .providers
            .get(id)
            .is_some_and(|selection| selection.disabled)
        {
            return Err(RegistryError::Disabled(id.to_owned()));
        }
        self.resolve_selected(&state, id, true)
    }

    /// Resolve and use the selected executable under the registry's launch
    /// lock. Use this for the synchronous spawn step only. The callback must
    /// finish before waiting for handshake and must not edit the registry.
    pub fn with_resolved<T>(
        &self,
        id: &str,
        use_provider: impl FnOnce(ResolvedProvider) -> T,
    ) -> Result<T, RegistryError> {
        validate_id(id)?;
        let _lock = self.lock(LockMode::Launch)?;
        Ok(use_provider(self.resolve(id)?))
    }

    /// Use an explicitly trusted local provider build. Bundled and installed
    /// providers remain available after removing the development link.
    pub fn link(&self, path: &Path) -> Result<ProviderEntry, RegistryError> {
        let path = canonicalize(path)?;
        let provider = read_provider(&path, None, ProviderSource::Local, None, true)?;
        let id = provider.manifest.id;
        self.edit(|state| {
            state.providers.entry(id.clone()).or_default().linked = Some(path);
            Ok(self.describe(state, &id))
        })
    }

    pub fn unlink(&self, id: &str) -> Result<(), RegistryError> {
        validate_id(id)?;
        self.edit(|state| {
            let selection = state
                .providers
                .get_mut(id)
                .ok_or_else(|| RegistryError::NotFound(id.to_owned()))?;
            if selection.linked.take().is_none() {
                return Err(RegistryError::NotFound(id.to_owned()));
            }
            Ok(())
        })
    }

    pub fn set_enabled(&self, id: &str, enabled: bool) -> Result<(), RegistryError> {
        validate_id(id)?;
        self.edit(|state| {
            if !state.providers.contains_key(id)
                && !self.bundled_path(id).is_some_and(|path| path.is_dir())
            {
                return Err(RegistryError::NotFound(id.to_owned()));
            }
            state.providers.entry(id.to_owned()).or_default().disabled = !enabled;
            Ok(())
        })
    }

    /// Install a signed executable for this platform. The public key must
    /// come from caller-owned trust configuration. The Ed25519 signature
    /// covers the manifest's exact bytes, including its executable hash.
    /// The current release stays available until the replacement is durable.
    pub fn install(
        &self,
        manifest_json: &[u8],
        binary: &[u8],
        signature_bytes: &[u8],
        public_key: &[u8; 32],
    ) -> Result<ProviderEntry, RegistryError> {
        self.install_package(
            InstallMode::Install,
            manifest_json,
            binary,
            signature_bytes,
            public_key,
        )
    }

    /// Update a bundled or previously installed provider.
    pub fn update(
        &self,
        manifest_json: &[u8],
        binary: &[u8],
        signature_bytes: &[u8],
        public_key: &[u8; 32],
    ) -> Result<ProviderEntry, RegistryError> {
        self.install_package(
            InstallMode::Update,
            manifest_json,
            binary,
            signature_bytes,
            public_key,
        )
    }

    fn install_package(
        &self,
        mode: InstallMode,
        manifest_json: &[u8],
        binary: &[u8],
        signature_bytes: &[u8],
        public_key: &[u8; 32],
    ) -> Result<ProviderEntry, RegistryError> {
        let manifest = ProviderManifest::parse(manifest_json)?;
        if manifest.target.is_none() {
            return Err(RegistryError::InvalidManifest(
                "installed providers require a platform target",
            ));
        }
        let binary_hash = manifest
            .sha256
            .as_deref()
            .ok_or(RegistryError::InvalidManifest(
                "installed providers require an executable checksum",
            ))?;
        if binary.is_empty() || binary.len() as u64 > MAX_EXECUTABLE_BYTES {
            return Err(RegistryError::InvalidManifest("invalid executable size"));
        }
        signature::UnparsedPublicKey::new(&signature::ED25519, public_key)
            .verify(manifest_json, signature_bytes)
            .map_err(|_| RegistryError::SignatureMismatch)?;
        if digest(binary) != binary_hash {
            return Err(RegistryError::ChecksumMismatch);
        }
        let release = digest(manifest_json);
        let id = manifest.id.clone();
        self.edit(|state| {
            let selection = state.providers.entry(id.clone()).or_default();
            let bundled = selection.installed.is_none() && self.read_bundle(&id, true).is_ok();
            if matches!(mode, InstallMode::Update) && selection.installed.is_none() && !bundled {
                return Err(RegistryError::NotFound(id.clone()));
            }
            self.stage_release(&manifest, &release, manifest_json, binary)?;
            if selection.installed.as_deref() != Some(&release) {
                selection.previous = selection.installed.replace(release);
                selection.previous_bundled = bundled && selection.previous.is_none();
            }
            Ok(self.describe(state, &id))
        })
    }

    /// Roll back to the previous verified installed release, or to the
    /// bundled provider when reverting the first installed replacement.
    pub fn rollback(&self, id: &str) -> Result<ProviderEntry, RegistryError> {
        validate_id(id)?;
        let (mut entry, warning) = self.edit_preserving_commit(|state| {
            let selection = state
                .providers
                .get_mut(id)
                .ok_or_else(|| RegistryError::NotFound(id.to_owned()))?;
            if let Some(previous) = &selection.previous {
                self.read_installed(id, previous, true)?;
                std::mem::swap(&mut selection.installed, &mut selection.previous);
                selection.previous_bundled = selection.previous.is_none();
            } else if selection.previous_bundled {
                self.read_bundle(id, true)?;
                selection.previous = selection.installed.take();
                selection.previous_bundled = false;
            } else {
                return Err(RegistryError::NoRollback(id.to_owned()));
            }
            Ok(self.describe(state, id))
        })?;
        entry.durability_warning = warning.map(|warning| warning.to_string());
        Ok(entry)
    }

    /// Deselect the provider and remove its installed files. A bundled copy
    /// remains discoverable and any explicit disabled state remains in force.
    /// An incomplete deletion can be retried after deselection.
    pub fn remove(&self, id: &str) -> Result<(), RegistryError> {
        self.remove_with(id, |path| fs::remove_dir_all(path))
    }

    fn remove_with(
        &self,
        id: &str,
        remove_files: impl FnOnce(&Path) -> io::Result<()>,
    ) -> Result<(), RegistryError> {
        validate_id(id)?;
        let _lock = self.lock(LockMode::Edit)?;
        let mut state = self.read_state()?;
        let deselected = state.providers.get_mut(id).is_some_and(|selection| {
            let removed = selection.linked.take().is_some()
                | selection.installed.take().is_some()
                | selection.previous.take().is_some();
            selection.previous_bundled = false;
            removed
        });
        let releases = self.releases(id);
        let has_files = match fs::symlink_metadata(&releases) {
            Ok(_) => true,
            Err(error) if error.kind() == io::ErrorKind::NotFound => false,
            Err(source) => return Err(io_error(&releases, source)),
        };
        if !deselected && !has_files {
            return Err(RegistryError::NotFound(id.to_owned()));
        }
        state.providers.retain(|_, selection| !selection.is_empty());
        // Retry this sync too after an earlier unconfirmed deselection.
        // Never remove files while a pre-commit selection could reappear.
        self.write_state(&state)?;
        if !has_files {
            return Ok(());
        }
        let cleanup_error = remove_files(&releases).err();
        let remaining = match fs::symlink_metadata(&releases) {
            Ok(_) => io::Error::other("release directory still exists"),
            Err(error) if error.kind() == io::ErrorKind::NotFound => return Ok(()),
            Err(error) => error,
        };
        Err(RegistryError::CleanupIncomplete {
            id: id.to_owned(),
            path: releases,
            source: cleanup_error.unwrap_or(remaining),
        })
    }

    fn lock(&self, mode: LockMode) -> Result<File, RegistryError> {
        create_dir_all(&self.state_root)?;
        let path = self.state_root.join("registry.lock");
        let lock = OpenOptions::new()
            .read(true)
            .write(true)
            .create(true)
            .truncate(false)
            .open(&path)
            .map_err(|error| io_error(&path, error))?;
        match mode {
            LockMode::Launch => lock.lock_shared(),
            LockMode::Edit => lock.lock(),
        }
        .map_err(|error| io_error(&path, error))?;
        Ok(lock)
    }

    fn edit<T>(
        &self,
        edit: impl FnOnce(&mut State) -> Result<T, RegistryError>,
    ) -> Result<T, RegistryError> {
        let (result, warning) = self.edit_preserving_commit(edit)?;
        if let Some(warning) = warning {
            return Err(warning);
        }
        Ok(result)
    }

    fn edit_preserving_commit<T>(
        &self,
        edit: impl FnOnce(&mut State) -> Result<T, RegistryError>,
    ) -> Result<(T, Option<RegistryError>), RegistryError> {
        let _lock = self.lock(LockMode::Edit)?;
        let mut state = self.read_state()?;
        let result = edit(&mut state)?;
        state.providers.retain(|_, selection| !selection.is_empty());
        match self.write_state(&state) {
            Ok(()) => self.prune_releases(&state),
            Err(warning @ RegistryError::CommitDurabilityUnconfirmed { .. }) => {
                // Keep both copies until a durable registry write confirms selection.
                return Ok((result, Some(warning)));
            }
            Err(error) => return Err(error),
        }
        Ok((result, None))
    }

    fn read_state(&self) -> Result<State, RegistryError> {
        let path = self.state_root.join(STATE_NAME);
        let bytes = match read_bounded(&path, MAX_STATE_BYTES) {
            Ok(bytes) => bytes,
            Err(RegistryError::Io { source, .. }) if source.kind() == io::ErrorKind::NotFound => {
                return Ok(State::default());
            }
            Err(error) => return Err(error),
        };
        let state: State = serde_json::from_slice(&bytes)?;
        if state.version != STATE_VERSION {
            return Err(RegistryError::InvalidState("unsupported schema version"));
        }
        for (id, selection) in &state.providers {
            validate_id(id)?;
            if selection
                .linked
                .as_ref()
                .is_some_and(|path| !path.is_absolute())
                || [
                    selection.installed.as_deref(),
                    selection.previous.as_deref(),
                ]
                .into_iter()
                .flatten()
                .any(|value| !valid_digest(value))
            {
                return Err(RegistryError::InvalidState("invalid provider selection"));
            }
        }
        Ok(state)
    }

    fn write_state(&self, state: &State) -> Result<(), RegistryError> {
        let bytes = serde_json::to_vec_pretty(state)?;
        if bytes.len() as u64 > MAX_STATE_BYTES {
            return Err(RegistryError::InvalidState("inventory is too large"));
        }
        let path = self.state_root.join(STATE_NAME);
        let mut temp = tempfile::NamedTempFile::new_in(&self.state_root)
            .map_err(|error| io_error(&path, error))?;
        temp.write_all(&bytes)
            .map_err(|error| io_error(&path, error))?;
        temp.as_file()
            .sync_all()
            .map_err(|error| io_error(&path, error))?;
        temp.persist(&path)
            .map_err(|error| io_error(&path, error.error))?;
        #[cfg(test)]
        let sync_parent = self.sync_state_parent;
        #[cfg(not(test))]
        let sync_parent = fsync_directory;
        sync_parent(&self.state_root).map_err(|source| RegistryError::CommitDurabilityUnconfirmed {
            path: self.state_root.clone(),
            source,
        })
    }

    fn describe(&self, state: &State, id: &str) -> ProviderEntry {
        let selection = state.providers.get(id);
        let mut entry = ProviderEntry {
            id: id.to_owned(),
            enabled: !selection.is_some_and(|selection| selection.disabled),
            source: None,
            manifest: None,
            rollback_available: selection.is_some_and(|selection| {
                selection.previous.is_some()
                    || (selection.previous_bundled && self.read_bundle(id, true).is_ok())
            }),
            error: None,
            durability_warning: None,
        };
        match self.resolve_selected(state, id, false) {
            Ok(provider) => {
                entry.source = Some(provider.source);
                entry.manifest = Some(provider.manifest);
            }
            Err(error) => entry.error = Some(error.to_string()),
        }
        entry
    }

    fn resolve_selected(
        &self,
        state: &State,
        id: &str,
        verify_executable: bool,
    ) -> Result<ResolvedProvider, RegistryError> {
        if let Some(selection) = state.providers.get(id) {
            if let Some(path) = &selection.linked {
                return read_provider(
                    path,
                    Some(id),
                    ProviderSource::Local,
                    None,
                    verify_executable,
                );
            }
            if let Some(release) = &selection.installed {
                return self.read_installed(id, release, verify_executable);
            }
        }
        self.read_bundle(id, verify_executable)
    }

    fn read_bundle(
        &self,
        id: &str,
        verify_executable: bool,
    ) -> Result<ResolvedProvider, RegistryError> {
        let path = self
            .bundled_path(id)
            .filter(|path| path.is_dir())
            .ok_or_else(|| RegistryError::NotFound(id.to_owned()))?;
        read_provider(
            &path,
            Some(id),
            ProviderSource::Bundled,
            None,
            verify_executable,
        )
    }

    fn bundled_path(&self, id: &str) -> Option<PathBuf> {
        self.bundled_root.as_ref().map(|path| path.join(id))
    }

    fn releases(&self, id: &str) -> PathBuf {
        self.state_root.join("releases").join(id)
    }

    fn read_installed(
        &self,
        id: &str,
        release: &str,
        verify_executable: bool,
    ) -> Result<ResolvedProvider, RegistryError> {
        read_provider(
            &self.releases(id).join(release),
            Some(id),
            ProviderSource::Installed,
            Some(release),
            verify_executable,
        )
    }

    fn stage_release(
        &self,
        manifest: &ProviderManifest,
        release: &str,
        manifest_json: &[u8],
        binary: &[u8],
    ) -> Result<(), RegistryError> {
        let id = &manifest.id;
        let releases = self.releases(id);
        let destination = releases.join(release);
        let occupied = match fs::symlink_metadata(&destination) {
            Ok(_) => true,
            Err(error) if error.kind() == io::ErrorKind::NotFound => false,
            Err(error) => return Err(io_error(&destination, error)),
        };
        if occupied && self.read_installed(id, release, true).is_ok() {
            return self.sync_release_path(&releases, &destination);
        }
        create_dir_all(&releases)?;
        let staged = tempfile::tempdir_in(&releases).map_err(|error| io_error(&releases, error))?;
        write_synced(&staged.path().join(MANIFEST_NAME), manifest_json, false)?;
        write_synced(
            &staged.path().join(manifest.executable_filename()),
            binary,
            true,
        )?;
        read_provider(
            staged.path(),
            Some(id),
            ProviderSource::Installed,
            Some(release),
            false,
        )?;
        sync_directory(staged.path())?;
        if occupied {
            // The digest still identifies this release in registry state.
            // Move the damaged copy aside under the edit lock so selection
            // and rollback history survive repair of the same artifact.
            let backup =
                tempfile::tempdir_in(&releases).map_err(|error| io_error(&releases, error))?;
            let damaged = backup.path().join("damaged");
            fs::rename(&destination, &damaged).map_err(|error| io_error(&destination, error))?;
            if let Err(error) = fs::rename(staged.path(), &destination) {
                if fs::rename(&damaged, &destination).is_err() {
                    let _recovery_path = backup.keep();
                }
                return Err(io_error(&destination, error));
            }
        } else {
            fs::rename(staged.path(), &destination)
                .map_err(|error| io_error(&destination, error))?;
        }
        self.sync_release_path(&releases, &destination)
    }

    fn sync_release_path(&self, releases: &Path, destination: &Path) -> Result<(), RegistryError> {
        // Flush the artifact and each directory entry that selection needs.
        // The provider's release directory and its parent can both be new.
        sync_directory(destination)?;
        sync_directory(releases)?;
        sync_directory(&self.state_root.join("releases"))?;
        sync_directory(&self.state_root)
    }

    fn prune_releases(&self, state: &State) {
        let root = self.state_root.join("releases");
        let Ok(providers) = fs::read_dir(root) else {
            return;
        };
        for provider in providers.flatten() {
            let Some(id) = provider.file_name().into_string().ok() else {
                continue;
            };
            if validate_id(&id).is_err() || !provider.file_type().is_ok_and(|kind| kind.is_dir()) {
                continue;
            }
            let Ok(releases) = fs::read_dir(provider.path()) else {
                continue;
            };
            let selection = state.providers.get(&id);
            for release in releases.flatten() {
                let Some(digest) = release.file_name().into_string().ok() else {
                    continue;
                };
                if valid_digest(&digest)
                    && !selection.is_some_and(|entry| {
                        entry.installed.as_deref() == Some(&digest)
                            || entry.previous.as_deref() == Some(&digest)
                    })
                {
                    let _ = fs::remove_dir_all(release.path());
                }
            }
        }
    }
}

fn read_provider(
    root: &Path,
    id: Option<&str>,
    source: ProviderSource,
    manifest_hash: Option<&str>,
    verify_executable: bool,
) -> Result<ResolvedProvider, RegistryError> {
    let root = canonicalize(root)?;
    let manifest_path = confined_file(&root, MANIFEST_NAME, MAX_MANIFEST_BYTES)?;
    let bytes = read_bounded(&manifest_path, MAX_MANIFEST_BYTES)?;
    if manifest_hash.is_some_and(|hash| digest(&bytes) != hash) {
        return Err(RegistryError::ChecksumMismatch);
    }
    let manifest = ProviderManifest::parse(&bytes)?;
    if id.is_some_and(|id| manifest.id != id) {
        return Err(RegistryError::InvalidManifest(
            "provider ID differs from its registration",
        ));
    }
    let executable = confined_file(&root, &manifest.executable_filename(), MAX_EXECUTABLE_BYTES)?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let metadata = fs::metadata(&executable).map_err(|error| io_error(&executable, error))?;
        if metadata.permissions().mode() & 0o111 == 0 {
            return Err(RegistryError::NotExecutable(executable));
        }
    }
    if verify_executable {
        if let Some(hash) = &manifest.sha256 {
            verify_file_hash(&executable, hash)?;
        }
    }
    Ok(ResolvedProvider {
        manifest,
        executable,
        source,
    })
}

fn confined_file(root: &Path, file: &str, max: u64) -> Result<PathBuf, RegistryError> {
    let path = canonicalize(&root.join(file))?;
    if !path.starts_with(root) {
        return Err(RegistryError::InvalidFile(path));
    }
    let metadata = fs::metadata(&path).map_err(|error| io_error(&path, error))?;
    if !metadata.is_file() || metadata.len() == 0 || metadata.len() > max {
        return Err(RegistryError::InvalidFile(path));
    }
    Ok(path)
}

fn verify_file_hash(path: &Path, hash: &str) -> Result<(), RegistryError> {
    let file = File::open(path).map_err(|error| io_error(path, error))?;
    let mut reader = file.take(MAX_EXECUTABLE_BYTES + 1);
    let mut hasher = Sha256::new();
    let mut buffer = [0; 16 * 1024];
    loop {
        let read = reader
            .read(&mut buffer)
            .map_err(|error| io_error(path, error))?;
        if read == 0 {
            break;
        }
        hasher.update(&buffer[..read]);
    }
    if reader.limit() == 0 {
        return Err(RegistryError::InvalidFile(path.to_owned()));
    }
    if digest_hex(&hasher.finalize()) != hash {
        return Err(RegistryError::ChecksumMismatch);
    }
    Ok(())
}

fn read_bounded(path: &Path, max: u64) -> Result<Vec<u8>, RegistryError> {
    let file = File::open(path).map_err(|error| io_error(path, error))?;
    if !file
        .metadata()
        .map_err(|error| io_error(path, error))?
        .is_file()
    {
        return Err(RegistryError::InvalidFile(path.to_owned()));
    }
    let mut bytes = Vec::new();
    file.take(max + 1)
        .read_to_end(&mut bytes)
        .map_err(|error| io_error(path, error))?;
    if bytes.len() as u64 > max {
        return Err(RegistryError::InvalidFile(path.to_owned()));
    }
    Ok(bytes)
}

fn write_synced(path: &Path, bytes: &[u8], executable: bool) -> Result<(), RegistryError> {
    let mut options = OpenOptions::new();
    options.write(true).create_new(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt;
        options.mode(if executable { 0o700 } else { 0o600 });
    }
    #[cfg(not(unix))]
    let _ = executable;
    let mut file = options.open(path).map_err(|error| io_error(path, error))?;
    file.write_all(bytes)
        .map_err(|error| io_error(path, error))?;
    file.sync_all().map_err(|error| io_error(path, error))
}

fn sync_directory(path: &Path) -> Result<(), RegistryError> {
    fsync_directory(path).map_err(|error| io_error(path, error))
}

#[cfg(unix)]
fn fsync_directory(path: &Path) -> io::Result<()> {
    File::open(path)?.sync_all()
}

#[cfg(not(unix))]
fn fsync_directory(_: &Path) -> io::Result<()> {
    Ok(())
}

fn create_dir_all(path: &Path) -> Result<(), RegistryError> {
    fs::create_dir_all(path).map_err(|error| io_error(path, error))
}

fn canonicalize(path: &Path) -> Result<PathBuf, RegistryError> {
    fs::canonicalize(path).map_err(|error| io_error(path, error))
}

fn io_error(path: &Path, source: io::Error) -> RegistryError {
    RegistryError::Io {
        path: path.to_owned(),
        source,
    }
}

#[cfg(test)]
mod tests;
