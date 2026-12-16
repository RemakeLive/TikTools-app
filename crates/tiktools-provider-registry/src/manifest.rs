use std::env::consts::{ARCH, OS};
use std::fmt::Write as _;

use ring::digest::SHA256;
use semver::Version;
use serde::{Deserialize, Serialize};

use crate::RegistryError;

pub const MANIFEST_NAME: &str = "provider.json";
pub const SCHEMA_VERSION: u32 = 1;
pub const PROTOCOL_VERSION: u32 = 1;
pub(crate) const MAX_MANIFEST_BYTES: u64 = 64 * 1024;

/// Metadata for a native LIVE provider. Installed providers require a target
/// and the SHA-256 of the executable named by the signed manifest.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ProviderManifest {
    pub schema_version: u32,
    pub id: String,
    pub name: String,
    pub version: Version,
    pub protocol: u32,
    pub executable: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub target: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub sha256: Option<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub capabilities: Vec<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub authentication: Vec<String>,
}

impl ProviderManifest {
    pub fn parse(bytes: &[u8]) -> Result<Self, RegistryError> {
        if bytes.len() as u64 > MAX_MANIFEST_BYTES {
            return Err(RegistryError::InvalidManifest("manifest is too large"));
        }
        let manifest: Self = serde_json::from_slice(bytes)?;
        manifest.validate()?;
        Ok(manifest)
    }

    fn validate(&self) -> Result<(), RegistryError> {
        if self.schema_version != SCHEMA_VERSION || self.protocol != PROTOCOL_VERSION {
            return Err(RegistryError::IncompatibleVersion {
                schema: self.schema_version,
                protocol: self.protocol,
            });
        }
        validate_id(&self.id)?;
        if self.name.trim().is_empty()
            || self.name.len() > 128
            || self.name.chars().any(char::is_control)
        {
            return Err(RegistryError::InvalidManifest("invalid display name"));
        }
        if !file_component(&self.executable) || self.executable.eq_ignore_ascii_case(MANIFEST_NAME)
        {
            return Err(RegistryError::InvalidManifest(
                "invalid executable filename",
            ));
        }
        if let Some(target) = self.target.as_deref() {
            if target != current_target() {
                return Err(RegistryError::WrongTarget {
                    requested: target.to_owned(),
                    current: current_target(),
                });
            }
        }
        if self
            .sha256
            .as_deref()
            .is_some_and(|digest| !valid_digest(digest))
        {
            return Err(RegistryError::InvalidManifest("invalid SHA-256"));
        }
        for values in [&self.capabilities, &self.authentication] {
            if values.len() > 64
                || values.iter().any(|item| !identifier(item))
                || values
                    .iter()
                    .collect::<std::collections::BTreeSet<_>>()
                    .len()
                    != values.len()
            {
                return Err(RegistryError::InvalidManifest(
                    "invalid capabilities or authentication methods",
                ));
            }
        }
        Ok(())
    }

    pub fn executable_filename(&self) -> String {
        if cfg!(windows) && !self.executable.to_ascii_lowercase().ends_with(".exe") {
            format!("{}.exe", self.executable)
        } else {
            self.executable.clone()
        }
    }
}

pub fn current_target() -> String {
    format!("{OS}-{ARCH}")
}

pub(crate) fn validate_id(id: &str) -> Result<(), RegistryError> {
    if file_component(id) && id.bytes().all(|byte| !byte.is_ascii_uppercase()) {
        Ok(())
    } else {
        Err(RegistryError::InvalidId(id.to_owned()))
    }
}

fn identifier(value: &str) -> bool {
    !value.is_empty()
        && value.len() <= 128
        && value.as_bytes()[0].is_ascii_alphanumeric()
        && value
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_' | b'.'))
}

fn file_component(value: &str) -> bool {
    // Reject device aliases on every platform so packages can move between
    // filesystems. Validation also excludes separators, drive prefixes, ADS
    // syntax, dot segments and names Windows would silently normalize.
    if !identifier(value) || value.ends_with('.') {
        return false;
    }
    let stem = value
        .split('.')
        .next()
        .unwrap_or_default()
        .to_ascii_lowercase();
    !matches!(stem.as_str(), "con" | "prn" | "aux" | "nul")
        && !["com", "lpt"].iter().any(|prefix| {
            stem.strip_prefix(prefix)
                .is_some_and(|suffix| matches!(suffix.as_bytes(), [b'0'..=b'9']))
        })
}

pub(crate) fn valid_digest(value: &str) -> bool {
    value.len() == 64
        && value
            .bytes()
            .all(|byte| matches!(byte, b'0'..=b'9' | b'a'..=b'f'))
}

pub(crate) fn digest(bytes: &[u8]) -> String {
    digest_hex(ring::digest::digest(&SHA256, bytes).as_ref())
}

pub(crate) fn digest_hex(bytes: &[u8]) -> String {
    let mut result = String::with_capacity(bytes.len() * 2);
    for byte in bytes {
        write!(result, "{byte:02x}").expect("writing to a String cannot fail");
    }
    result
}
