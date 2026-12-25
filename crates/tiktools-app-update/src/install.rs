//! Transfer a previously verified update to Packager after desktop shutdown.
use crate::{
    detect_installation,
    packager::{Update, UpdateFormat},
    AuthenticatedRelease, InstallationType, VerifiedPackage,
};
use std::{
    io::Read,
    path::PathBuf,
    process::{Command, Stdio},
    sync::Arc,
    time::{Duration, Instant},
};
use thiserror::Error;

#[derive(Debug, Error)]
pub enum InstallError {
    #[error("the installation source is no longer supported or has changed")]
    SourceChanged,
    #[error("the verified update is incompatible with this installation")]
    Unsupported,
    #[error("the installer failed: {0}")]
    Installer(String),
    #[error("the updated application could not be validated or restarted")]
    Restart,
}

/// A one-use handoff containing only authenticated metadata and verified bytes.
pub struct InstallPlan {
    update: Update,
    bytes: Vec<u8>,
    target: PathBuf,
    expected_version: String,
    kind: InstallationType,
}

impl InstallPlan {
    pub(crate) fn new(
        release: Arc<AuthenticatedRelease>,
        package: VerifiedPackage,
        target: PathBuf,
        _current: String,
        kind: InstallationType,
    ) -> Result<Self, InstallError> {
        let validated = &release.release;
        if !validated.available {
            return Err(InstallError::Unsupported);
        }
        let format = validated
            .release
            .format(&validated.target)
            .ok_or(InstallError::Unsupported)?;
        match (kind, validated.target.as_str(), &format) {
            (InstallationType::AppImage, "linux-x86_64", UpdateFormat::AppImage)
                if cfg!(target_os = "linux") => {}
            (InstallationType::Nsis, "windows-x86_64", UpdateFormat::Nsis)
                if cfg!(target_os = "windows") => {}
            _ => return Err(InstallError::Unsupported),
        }
        let version = validated.release.version.to_string();
        let update = Update {
            extract_path: target.clone(),
            format,
        };
        Ok(Self {
            update,
            bytes: package.into_bytes(),
            target,
            expected_version: version,
            kind,
        })
    }

    /// Must be called only after the desktop, runtime, and instance lock have
    /// been dropped. Packager atomically moves the old image before writing.
    pub fn apply(self) -> Result<(), InstallError> {
        let detected = detect_installation();
        if detected.kind != self.kind || detected.target.as_ref() != Some(&self.target) {
            return Err(InstallError::SourceChanged);
        }
        if self.kind == InstallationType::AppImage {
            preflight_appimage(&self.bytes, &self.target, &self.expected_version)?;
        }
        install_package(&self.update, self.bytes)?;
        if self.kind != InstallationType::AppImage {
            // Packager exits after launching NSIS; a return cannot prove success.
            return Err(InstallError::Restart);
        }
        validate_version(&self.target, &self.expected_version)?;
        appimage_command(&self.target)
            .spawn()
            .map_err(|_| InstallError::Restart)?;
        Ok(())
    }
}

#[cfg(target_os = "linux")]
fn preflight_appimage(
    bytes: &[u8],
    target: &std::path::Path,
    expected: &str,
) -> Result<(), InstallError> {
    use std::io::Write;
    use std::os::unix::fs::PermissionsExt;

    let parent = target.parent().ok_or(InstallError::Unsupported)?;
    let mut temporary = tempfile::Builder::new()
        .prefix(".tiktools-update-check-")
        .tempfile_in(parent)
        .map_err(|error| InstallError::Installer(error.to_string()))?;
    temporary
        .write_all(bytes)
        .and_then(|_| temporary.flush())
        .map_err(|error| InstallError::Installer(error.to_string()))?;
    temporary
        .as_file()
        .set_permissions(std::fs::Permissions::from_mode(0o700))
        .map_err(|error| InstallError::Installer(error.to_string()))?;
    // Close the write handle before executing; TempPath removes the file on drop.
    let path = temporary.into_temp_path();
    validate_version(&path, expected)
}

#[cfg(not(target_os = "linux"))]
fn preflight_appimage(_: &[u8], _: &std::path::Path, _: &str) -> Result<(), InstallError> {
    Err(InstallError::Unsupported)
}

fn install_package(update: &Update, bytes: Vec<u8>) -> Result<(), InstallError> {
    update
        .install(bytes)
        .map_err(|error| InstallError::Installer(error.to_string()))
}

/// AppRun adds paths from its mounted image to the environment. Those paths
/// refer to the old image during replacement and must not leak into the new one.
fn appimage_command(path: &std::path::Path) -> Command {
    #[cfg(target_os = "linux")]
    let mut command = Command::new(path);
    #[cfg(not(target_os = "linux"))]
    let command = Command::new(path);
    #[cfg(target_os = "linux")]
    {
        let mount = std::env::var_os("APPDIR").map(PathBuf::from);
        for name in ["APPDIR", "APPIMAGE", "ARGV0", "OWD"] {
            command.env_remove(name);
        }
        if let Some(mount) = mount {
            for name in [
                "PATH",
                "LD_LIBRARY_PATH",
                "LD_PRELOAD",
                "XDG_DATA_DIRS",
                "GIO_EXTRA_MODULES",
                "GTK_PATH",
                "QT_PLUGIN_PATH",
            ] {
                if let Some(value) = std::env::var_os(name) {
                    match without_mount_paths(&value, &mount) {
                        Some(value) => {
                            command.env(name, value);
                        }
                        None => {
                            command.env_remove(name);
                        }
                    }
                }
            }
            for name in ["GSETTINGS_SCHEMA_DIR", "QT_QPA_PLATFORM_PLUGIN_PATH"] {
                if std::env::var_os(name)
                    .is_some_and(|value| PathBuf::from(value).starts_with(&mount))
                {
                    command.env_remove(name);
                }
            }
        }
    }
    command
}

#[cfg(target_os = "linux")]
fn without_mount_paths(
    value: &std::ffi::OsStr,
    mount: &std::path::Path,
) -> Option<std::ffi::OsString> {
    let paths: Vec<_> = std::env::split_paths(value)
        .filter(|path| !path.starts_with(mount))
        .collect();
    if paths.is_empty() {
        None
    } else {
        std::env::join_paths(paths).ok()
    }
}

fn validate_version(path: &std::path::Path, expected: &str) -> Result<(), InstallError> {
    // A concurrent fork can briefly hold the just-written file open, so exec
    // reports ETXTBSY ("text file busy"). Retry only that transient error.
    let mut child = {
        let mut attempts = 0;
        loop {
            match appimage_command(path)
                .arg("--version")
                .stdout(Stdio::piped())
                .stderr(Stdio::null())
                .spawn()
            {
                Ok(child) => break child,
                Err(error) if error.raw_os_error() == Some(26) && attempts < 50 => {
                    attempts += 1;
                    std::thread::sleep(Duration::from_millis(10));
                }
                Err(_) => return Err(InstallError::Restart),
            }
        }
    };
    let deadline = Instant::now() + Duration::from_secs(15);
    loop {
        match child.try_wait() {
            Ok(Some(status)) if status.success() => {
                let mut output = String::new();
                child
                    .stdout
                    .take()
                    .ok_or(InstallError::Restart)?
                    .take(1024)
                    .read_to_string(&mut output)
                    .map_err(|_| InstallError::Restart)?;
                return if output.trim() == expected {
                    Ok(())
                } else {
                    Err(InstallError::Restart)
                };
            }
            Ok(Some(_)) | Err(_) => return Err(InstallError::Restart),
            Ok(None) if Instant::now() >= deadline => {
                let _ = child.kill();
                let _ = child.wait();
                return Err(InstallError::Restart);
            }
            Ok(None) => std::thread::sleep(Duration::from_millis(50)),
        }
    }
}

#[cfg(all(test, target_os = "linux"))]
mod tests;
