//! Discovers local, installed and bundled LIVE providers.
//!
//! The registry treats a development link and a bundled directory as locally
//! trusted sources. Downloaded executables are trusted only when an explicitly
//! trusted Ed25519 key signs their manifest and the executable matches its
//! pinned SHA-256 digest. Process isolation and permissions belong to the host.

#![deny(unsafe_code)]

mod manifest;
#[cfg(windows)]
#[allow(unsafe_code)]
mod windows_fs;

use std::collections::{BTreeMap, BTreeSet};
use std::fs::{self, File, OpenOptions};
use std::io::{self, Read, Write};
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant};

use ring::signature;
use serde::{Deserialize, Serialize};

pub use manifest::{
    current_target, ProviderManifest, MANIFEST_NAME, PROTOCOL_VERSION, SCHEMA_VERSION,
};
use manifest::{digest, digest_hex, valid_digest, validate_id, MAX_MANIFEST_BYTES};

pub const MAX_EXECUTABLE_BYTES: u64 = 256 * 1024 * 1024;
const MAX_STATE_BYTES: u64 = 4 * 1024 * 1024;
const STATE_NAME: &str = "registry.json";
const STATE_VERSION: u32 = 1;
const LAUNCH_LOCK_RETRY: Duration = Duration::from_millis(10);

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
    #[error("Confirm the CLI rollback target for {id} ({description}) with --first-rollback {expected}. The running host may ship a different build.")]
    ConfirmFirstRollback {
        id: String,
        description: String,
        expected: String,
    },
    #[error(
        "an installed release already exists, inspect provider info and omit --first-rollback"
    )]
    AlreadyInstalled,
    #[error("provider launch was cancelled")]
    LaunchCancelled,
    #[error("provider launch timed out while resolving its selection")]
    LaunchTimedOut,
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
    /// Present when an applied rollback could not retain a reverse target.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub rollback_warning: Option<String>,
    /// Durable selection beneath a development override. Included in detailed views.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub selection: Option<ProviderSelection>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProviderSelection {
    pub source: ProviderSource,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub release_digest: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub manifest: Option<ProviderManifest>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
}

#[derive(Debug, Clone)]
pub struct ProviderRegistry {
    state_root: PathBuf,
    bundled_root: Option<PathBuf>,
    first_rollback: FirstRollback,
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
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    installed_bundled: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    previous: Option<String>,
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    previous_bundled: bool,
}

impl Selection {
    fn has_package(&self) -> bool {
        self.linked.is_some() || self.installed.is_some() || self.can_rollback()
    }

    fn is_empty(&self) -> bool {
        !self.disabled && !self.has_package()
    }

    fn can_rollback(&self) -> bool {
        self.previous.is_some() || self.previous_bundled
    }
}

#[derive(Debug, Clone)]
enum FirstRollback {
    RegistryBundle,
    Confirm(Option<String>),
}

struct BundleSnapshot {
    manifest: ProviderManifest,
    bytes: Vec<u8>,
    binary: Vec<u8>,
    release: String,
}

#[derive(Clone, Copy)]
pub enum InstallMode {
    Add,
    Install,
    Update,
}

pub fn valid_key_id(id: &str) -> bool {
    let lower = id.to_ascii_lowercase();
    !id.is_empty()
        && id.len() <= 64
        && id
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
        && !matches!(lower.as_str(), "con" | "prn" | "aux" | "nul")
        && !["com", "lpt"].iter().any(|prefix| {
            lower
                .strip_prefix(prefix)
                .is_some_and(|suffix| matches!(suffix.as_bytes(), [b'0'..=b'9']))
        })
}

#[derive(Serialize)]
pub struct CatalogItem {
    pub publisher: String,
    pub id: String,
    pub name: String,
    pub release: String,
}

struct SignedPackage {
    publisher: String,
    root: PathBuf,
    manifest: ProviderManifest,
    bytes: Vec<u8>,
    signature: Vec<u8>,
    key: [u8; 32],
}

impl ProviderRegistry {
    fn signed_package(
        &self,
        directory: &Path,
        key_id: &str,
    ) -> Result<SignedPackage, RegistryError> {
        if !valid_key_id(key_id) {
            return Err(RegistryError::InvalidId(key_id.to_owned()));
        }
        let root = canonicalize(directory)?;
        let read = |name: &str, limit| read_bounded(&confined_file(&root, name, limit)?, limit);
        let bytes = read(MANIFEST_NAME, MAX_MANIFEST_BYTES)?;
        let manifest = ProviderManifest::parse(&bytes)?;
        let keys = canonicalize(&self.state_root.join("trusted-keys"))?;
        let key_path = confined_file(&keys, &format!("{key_id}.pub"), 32)?;
        let key: [u8; 32] = read_bounded(&key_path, 32)?
            .try_into()
            .map_err(|_| RegistryError::InvalidFile(key_path))?;
        let signature = read("provider.sig", 64)?;
        signature::UnparsedPublicKey::new(&signature::ED25519, key)
            .verify(&bytes, &signature)
            .map_err(|_| RegistryError::SignatureMismatch)?;
        Ok(SignedPackage {
            publisher: key_id.to_owned(),
            root,
            manifest,
            bytes,
            signature,
            key,
        })
    }

    fn apply_package(
        &self,
        package: SignedPackage,
        mode: InstallMode,
    ) -> Result<ProviderEntry, RegistryError> {
        let executable = confined_file(
            &package.root,
            &package.manifest.executable_filename(),
            MAX_EXECUTABLE_BYTES,
        )?;
        let binary = read_bounded(&executable, MAX_EXECUTABLE_BYTES)?;
        self.install_package(
            mode,
            &package.bytes,
            &binary,
            &package.signature,
            &package.key,
        )
    }

    pub fn apply_directory(
        &self,
        directory: &Path,
        key_id: &str,
        mode: InstallMode,
    ) -> Result<ProviderEntry, RegistryError> {
        self.apply_package(self.signed_package(directory, key_id)?, mode)
    }

    fn catalog_package(&self, id: &str) -> Result<SignedPackage, RegistryError> {
        validate_id(id)?;
        let catalog = canonicalize(&self.state_root.join("catalog"))?;
        let root = canonicalize(&catalog.join(id))?;
        if root.parent() != Some(catalog.as_path()) {
            return Err(RegistryError::InvalidFile(root));
        }
        // The publisher tag selects an already trusted key, never a package-supplied key.
        let tag = read_bounded(&confined_file(&root, "publisher.txt", 66)?, 66)?;
        let key_id = std::str::from_utf8(&tag)
            .map_err(|_| RegistryError::InvalidManifest("bad publisher"))?;
        let package = self.signed_package(&root, key_id.trim())?;
        if package.manifest.id != id
            || package.manifest.target.is_none()
            || package.manifest.sha256.is_none()
        {
            return Err(RegistryError::InvalidManifest(
                "incompatible catalog package",
            ));
        }
        confined_file(
            &root,
            &package.manifest.executable_filename(),
            MAX_EXECUTABLE_BYTES,
        )?;
        Ok(package)
    }

    /// Only verified packages for this platform can appear in the desktop chooser.
    pub fn catalog(&self) -> Result<Vec<CatalogItem>, RegistryError> {
        let path = self.state_root.join("catalog");
        let entries = match fs::read_dir(&path) {
            Ok(entries) => entries,
            Err(e) if e.kind() == io::ErrorKind::NotFound => return Ok(Vec::new()),
            Err(e) => return Err(io_error(&path, e)),
        };
        let mut items = Vec::new();
        for entry in entries {
            let entry = entry.map_err(|e| io_error(&path, e))?;
            let Ok(id) = entry.file_name().into_string() else {
                continue;
            };
            if let Ok(package) = self.catalog_package(&id) {
                items.push(CatalogItem {
                    publisher: package.publisher,
                    id,
                    name: package.manifest.name,
                    release: digest(&package.bytes),
                });
            }
        }
        items.sort_by(|a, b| a.name.cmp(&b.name).then(a.id.cmp(&b.id)));
        Ok(items)
    }

    /// Add a first-party release selected from the host's embedded catalog.
    /// The webview can only echo a digest. The host supplies the pin and key.
    pub fn add_pinned(
        &self,
        id: &str,
        release: &str,
        manifest: &[u8],
        binary: &[u8],
        signature: &[u8],
        public_key: &[u8; 32],
    ) -> Result<ProviderEntry, RegistryError> {
        if digest(manifest) != release || ProviderManifest::parse(manifest)?.id != id {
            return Err(RegistryError::ChecksumMismatch);
        }
        self.install_package(InstallMode::Add, manifest, binary, signature, public_key)
    }

    pub fn add_from_catalog(
        &self,
        id: &str,
        release: &str,
    ) -> Result<ProviderEntry, RegistryError> {
        let package = self.catalog_package(id)?;
        if digest(&package.bytes) != release {
            return Err(RegistryError::ChecksumMismatch);
        }
        self.apply_package(package, InstallMode::Add)
    }

    /// `bundled_root` contains one directory per provider ID, each with a
    /// `provider.json` and the executable beside it.
    pub fn new(state_root: impl Into<PathBuf>, bundled_root: Option<PathBuf>) -> Self {
        Self {
            state_root: state_root.into(),
            bundled_root,
            first_rollback: FirstRollback::RegistryBundle,
            #[cfg(test)]
            sync_state_parent: fsync_directory,
        }
    }

    /// Offline callers cannot infer which bundle a separate host used.
    /// Require an explicit first rollback choice under the install lock.
    pub fn offline_install(mut self, confirmation: Option<String>) -> Self {
        self.first_rollback = FirstRollback::Confirm(confirmation);
        self
    }

    /// List providers and report individual package errors on the corresponding
    /// rows. Inspecting the inventory never creates the user registry.
    pub fn list(&self) -> Result<Vec<ProviderEntry>, RegistryError> {
        let state = self.read_state()?;
        // A removed package may leave an availability preference behind.
        let mut ids: BTreeSet<String> = state
            .providers
            .iter()
            .filter(|(_, selection)| selection.has_package())
            .map(|(id, _)| id.clone())
            .collect();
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

    /// Inspect the current provider and any selection beneath a local link.
    pub fn inspect(&self, id: &str) -> Result<ProviderEntry, RegistryError> {
        validate_id(id)?;
        let state = self.read_state()?;
        if !state.providers.contains_key(id)
            && !self.bundled_path(id).is_some_and(|path| path.is_dir())
        {
            return Err(RegistryError::NotFound(id.to_owned()));
        }
        Ok(self.describe_selection(&state, id))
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
    /// lock. The synchronous callback performs only the spawn step.
    pub fn with_resolved<T>(
        &self,
        id: &str,
        use_provider: impl FnOnce(ResolvedProvider) -> T,
    ) -> Result<T, RegistryError> {
        self.with_resolved_until(
            id,
            Instant::now() + Duration::from_secs(5),
            || false,
            use_provider,
        )
    }

    /// Acquire the shared launch lock with bounded, cancellable retries,
    /// then keep it through resolution and spawn. The callback must return
    /// before waiting for handshake and must not edit the registry.
    pub fn with_resolved_until<T>(
        &self,
        id: &str,
        deadline: Instant,
        cancelled: impl Fn() -> bool,
        use_provider: impl FnOnce(ResolvedProvider) -> T,
    ) -> Result<T, RegistryError> {
        validate_id(id)?;
        let check = || {
            if cancelled() {
                Err(RegistryError::LaunchCancelled)
            } else if Instant::now() >= deadline {
                Err(RegistryError::LaunchTimedOut)
            } else {
                Ok(())
            }
        };
        check()?;
        let (lock, path) = self.open_lock()?;
        loop {
            check()?;
            match lock.try_lock_shared() {
                Ok(()) => break,
                Err(fs::TryLockError::WouldBlock) => {
                    std::thread::sleep(
                        LAUNCH_LOCK_RETRY.min(deadline.saturating_duration_since(Instant::now())),
                    );
                }
                Err(fs::TryLockError::Error(error)) => return Err(io_error(&path, error)),
            }
        }
        check()?;
        let provider = self.resolve(id);
        check()?;
        Ok(use_provider(provider?))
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
            if matches!(mode, InstallMode::Add)
                && (state.providers.get(&id).is_some_and(Selection::has_package)
                    || self.bundled_path(&id).is_some_and(|path| path.exists()))
            {
                return Err(RegistryError::AlreadyInstalled);
            }
            let selection = state.providers.entry(id.clone()).or_default();
            let bundle = selection
                .installed
                .is_none()
                .then(|| self.read_bundle(&id, true).ok())
                .flatten();
            if matches!(mode, InstallMode::Update)
                && selection.installed.is_none()
                && bundle.is_none()
            {
                return Err(RegistryError::NotFound(id.clone()));
            }
            let snapshot = bundle.map(Self::snapshot_bundle).transpose()?;
            if let FirstRollback::Confirm(confirmation) = &self.first_rollback {
                if selection.installed.is_some() {
                    if confirmation.is_some() {
                        return Err(RegistryError::AlreadyInstalled);
                    }
                } else {
                    let target = snapshot.as_ref().filter(|bundle| bundle.release != release);
                    let expected = target.map_or("none", |bundle| bundle.release.as_str());
                    if confirmation.as_deref() != Some(expected) {
                        return Err(RegistryError::ConfirmFirstRollback {
                            id: id.clone(),
                            description: target.map_or_else(
                                || "no previous release".to_owned(),
                                |bundle| format!("bundled version {}", bundle.manifest.version),
                            ),
                            expected: expected.to_owned(),
                        });
                    }
                }
            }
            self.stage_release(&manifest, &release, manifest_json, binary)?;
            if selection.installed.as_deref() != Some(&release) {
                let prior = match selection.installed.take() {
                    Some(digest) => Some((digest, selection.installed_bundled)),
                    None => snapshot
                        .map(|bundle| self.stage_bundle(bundle))
                        .transpose()?
                        .filter(|digest| digest != &release)
                        .map(|digest| (digest, true)),
                };
                let (previous, previous_bundled) =
                    prior.map_or((None, false), |(digest, bundled)| (Some(digest), bundled));
                selection.previous = previous;
                selection.previous_bundled = previous_bundled;
                selection.installed = Some(release);
            }
            selection.installed_bundled = false;
            Ok(self.describe(state, &id))
        })
    }

    /// Roll back to the previous verified release. Bundled targets are backed
    /// by a pinned shared copy, independent of either executable's bundle root.
    pub fn rollback(&self, id: &str) -> Result<ProviderEntry, RegistryError> {
        self.rollback_with_outgoing_pin(id, |bundle| self.pin_bundle(bundle))
    }

    fn rollback_with_outgoing_pin(
        &self,
        id: &str,
        pin_outgoing: impl FnOnce(ResolvedProvider) -> Result<String, RegistryError>,
    ) -> Result<ProviderEntry, RegistryError> {
        validate_id(id)?;
        let (mut entry, warning) = self.edit_preserving_commit(|state| {
            let selection = state
                .providers
                .get_mut(id)
                .ok_or_else(|| RegistryError::NotFound(id.to_owned()))?;
            let target = self.read_rollback_target(id, selection)?;
            if selection.previous.is_none() {
                // Migrate a bundle fallback written by an earlier registry
                // before exposing it as a shared selection.
                selection.previous = Some(self.pin_bundle(target)?);
            }
            let mut rollback_warning = None;
            if selection.installed.is_none() {
                // A legacy profile may be sitting at an implicit fallback.
                // Preserve it as a reverse target when it can be pinned.
                match self.read_bundle(id, true).and_then(pin_outgoing) {
                    Ok(digest) => {
                        selection.installed = Some(digest);
                        selection.installed_bundled = true;
                    }
                    Err(error) => {
                        rollback_warning = Some(format!(
                            "Rollback applied without preserving the reverse target ({error})"
                        ));
                    }
                }
            }
            std::mem::swap(&mut selection.installed, &mut selection.previous);
            std::mem::swap(
                &mut selection.installed_bundled,
                &mut selection.previous_bundled,
            );
            let mut entry = self.describe_selection(state, id);
            entry.rollback_warning = rollback_warning;
            Ok(entry)
        })?;
        entry.durability_warning = warning.map(|warning| warning.to_string());
        Ok(entry)
    }

    fn read_rollback_target(
        &self,
        id: &str,
        selection: &Selection,
    ) -> Result<ResolvedProvider, RegistryError> {
        if let Some(release) = &selection.previous {
            self.read_release(id, release, selection.previous_bundled, true)
        } else if selection.previous_bundled {
            self.read_bundle(id, true)
        } else {
            Err(RegistryError::NoRollback(id.to_owned()))
        }
    }

    fn pin_bundle(&self, provider: ResolvedProvider) -> Result<String, RegistryError> {
        self.stage_bundle(Self::snapshot_bundle(provider)?)
    }

    fn snapshot_bundle(provider: ResolvedProvider) -> Result<BundleSnapshot, RegistryError> {
        let mut manifest = provider.manifest;
        let binary = read_bounded(&provider.executable, MAX_EXECUTABLE_BYTES)?;
        let hash = digest(&binary);
        if manifest
            .sha256
            .as_deref()
            .is_some_and(|expected| expected != hash)
        {
            return Err(RegistryError::ChecksumMismatch);
        }
        manifest.target = Some(current_target());
        manifest.sha256 = Some(hash);
        let bytes = serde_json::to_vec(&manifest)?;
        let release = digest(&bytes);
        Ok(BundleSnapshot {
            manifest,
            bytes,
            binary,
            release,
        })
    }

    fn stage_bundle(&self, bundle: BundleSnapshot) -> Result<String, RegistryError> {
        self.stage_release(
            &bundle.manifest,
            &bundle.release,
            &bundle.bytes,
            &bundle.binary,
        )?;
        Ok(bundle.release)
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
        let _lock = self.edit_lock()?;
        let mut state = self.read_state()?;
        let deselected = state.providers.get_mut(id).is_some_and(|selection| {
            let removed = selection.linked.take().is_some()
                | selection.installed.take().is_some()
                | selection.previous.take().is_some();
            selection.previous_bundled = false;
            selection.installed_bundled = false;
            removed
        });
        let releases = self.releases(id);
        if !deselected
            && fs::symlink_metadata(&releases)
                .is_err_and(|error| error.kind() == io::ErrorKind::NotFound)
        {
            return Err(RegistryError::NotFound(id.to_owned()));
        }
        state.providers.retain(|_, selection| !selection.is_empty());
        // Retry this sync too after an earlier unconfirmed deselection.
        // Never remove files while a pre-commit selection could reappear.
        self.write_state(&state)?;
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

    fn open_lock(&self) -> Result<(File, PathBuf), RegistryError> {
        create_dir_all(&self.state_root)?;
        let path = self.state_root.join("registry.lock");
        let lock = OpenOptions::new()
            .read(true)
            .write(true)
            .create(true)
            .truncate(false)
            .open(&path)
            .map_err(|error| io_error(&path, error))?;
        Ok((lock, path))
    }

    fn edit_lock(&self) -> Result<File, RegistryError> {
        let (lock, path) = self.open_lock()?;
        lock.lock().map_err(|error| io_error(&path, error))?;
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
        let _lock = self.edit_lock()?;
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
                || (selection.installed_bundled && selection.installed.is_none())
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
        #[cfg(windows)]
        windows_fs::persist(temp, &path).map_err(|error| io_error(&path, error))?;
        #[cfg(not(windows))]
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
            rollback_available: selection
                .is_some_and(|selection| self.read_rollback_target(id, selection).is_ok()),
            error: None,
            durability_warning: None,
            rollback_warning: None,
            selection: None,
        };
        match self.resolve_selected(state, id, false) {
            Ok(provider) => {
                entry.source = Some(provider.source);
                entry.manifest = Some(provider.manifest);
            }
            Err(error) => {
                // Keep broken packages manageable without treating them as resolved.
                entry.source = selection.and_then(|selection| {
                    if selection.linked.is_some() {
                        Some(ProviderSource::Local)
                    } else if selection.installed.is_some() && !selection.installed_bundled {
                        Some(ProviderSource::Installed)
                    } else {
                        None
                    }
                });
                entry.error = Some(error.to_string());
            }
        }
        entry
    }

    fn describe_selection(&self, state: &State, id: &str) -> ProviderEntry {
        let mut entry = self.describe(state, id);
        let selection = state.providers.get(id);
        let release = selection.and_then(|selection| selection.installed.as_deref());
        let bundled = selection.is_some_and(|selection| selection.installed_bundled);
        let (source, resolved) = if let Some(release) = release {
            (
                if bundled {
                    ProviderSource::Bundled
                } else {
                    ProviderSource::Installed
                },
                self.read_release(id, release, bundled, true),
            )
        } else if self.bundled_path(id).is_some_and(|path| path.is_dir()) {
            (ProviderSource::Bundled, self.read_bundle(id, true))
        } else {
            return entry;
        };
        let (manifest, error) = match resolved {
            Ok(provider) => (Some(provider.manifest), None),
            Err(error) => (None, Some(error.to_string())),
        };
        if !selection.is_some_and(|selection| selection.linked.is_some()) {
            entry.source = manifest.as_ref().map(|_| source);
            entry.manifest = manifest.clone();
            entry.error = error.clone();
        }
        entry.selection = Some(ProviderSelection {
            source,
            release_digest: release.map(str::to_owned),
            manifest,
            error,
        });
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
                return self.read_release(
                    id,
                    release,
                    selection.installed_bundled,
                    verify_executable,
                );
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

    fn read_release(
        &self,
        id: &str,
        release: &str,
        bundled: bool,
        verify_executable: bool,
    ) -> Result<ResolvedProvider, RegistryError> {
        read_provider(
            &self.releases(id).join(release),
            Some(id),
            if bundled {
                ProviderSource::Bundled
            } else {
                ProviderSource::Installed
            },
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
        if occupied && self.read_release(id, release, false, true).is_ok() {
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
    let mut hasher = ring::digest::Context::new(&ring::digest::SHA256);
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
    if digest_hex(hasher.finish().as_ref()) != hash {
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
