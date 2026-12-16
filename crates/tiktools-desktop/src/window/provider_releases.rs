//! Pinned official releases. Network locations and keys never come from the UI.
use std::{collections::BTreeMap, time::Duration};
use tiktools_control_api::ApiError;
use tiktools_provider_registry::{
    current_target, CatalogItem, ProviderEntry, ProviderManifest, ProviderRegistry, RegistryError,
    MAX_EXECUTABLE_BYTES,
};

#[derive(serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct Pin {
    pub id: String,
    name: String,
    version: String,
    repository: String,
    public_key: String,
    artifacts: BTreeMap<String, String>,
}

pub(super) fn catalog() -> Result<Vec<Pin>, ApiError> {
    #[derive(serde::Deserialize)]
    #[serde(rename_all = "camelCase")]
    struct Pins {
        schema_version: u32,
        providers: Vec<Pin>,
    }
    let lock: Pins = serde_json::from_str(include_str!("../../../../providers.lock"))
        .map_err(|e| ApiError::internal(e.to_string()))?;
    if lock.schema_version != 2 {
        return Err(ApiError::internal("invalid provider catalog version"));
    }
    Ok(lock.providers)
}

fn download_error() -> ApiError {
    ApiError::new(
        "provider_error",
        "Unable to download the signed LIVE provider",
    )
}

async fn asset(client: &reqwest::Client, url: String, limit: u64) -> Result<Vec<u8>, ApiError> {
    let mut response = client.get(url).send().await.map_err(|_| download_error())?;
    if !response.status().is_success() || response.content_length().is_some_and(|n| n > limit) {
        return Err(download_error());
    }
    let mut bytes = Vec::new();
    while let Some(chunk) = response.chunk().await.map_err(|_| download_error())? {
        if bytes.len() as u64 + chunk.len() as u64 > limit {
            return Err(download_error());
        }
        bytes.extend_from_slice(&chunk);
    }
    Ok(bytes)
}

impl Pin {
    pub fn item(&self) -> Option<CatalogItem> {
        Some(CatalogItem {
            publisher: "RemakeLive".into(),
            id: self.id.clone(),
            name: self.name.clone(),
            release: self.artifacts.get(&current_target())?.clone(),
        })
    }

    pub async fn download(&self, selected: &str) -> Result<Package, ApiError> {
        // Budget the entire transfer below the 150s client deadline. Registry
        // commits run separately and must not be cancelled midway.
        tokio::time::timeout(Duration::from_secs(120), self.fetch(selected))
            .await
            .map_err(|_| download_error())?
    }

    async fn fetch(&self, selected: &str) -> Result<Package, ApiError> {
        let target = current_target();
        let release = self
            .artifacts
            .get(&target)
            .filter(|pin| pin.as_str() == selected)
            .ok_or_else(|| ApiError::invalid_params("unknown provider release"))?;
        if self.public_key.len() != 64 || !self.public_key.is_ascii() {
            return Err(download_error());
        }
        let mut key = [0u8; 32];
        for (slot, pair) in key
            .iter_mut()
            .zip(self.public_key.as_bytes().as_chunks::<2>().0)
        {
            let text = std::str::from_utf8(pair).map_err(|_| download_error())?;
            *slot = u8::from_str_radix(text, 16).map_err(|_| download_error())?;
        }
        let client = reqwest::Client::builder()
            .https_only(true)
            .timeout(Duration::from_secs(60))
            .build()
            .map_err(|_| download_error())?;
        let prefix = format!(
            "https://github.com/RemakeLive/{}/releases/download/v{}/{}-",
            self.repository, self.version, target
        );
        let bytes = asset(&client, format!("{prefix}provider.json"), 65536).await?;
        let manifest = ProviderManifest::parse(&bytes).map_err(|_| download_error())?;
        if manifest.id != self.id
            || manifest.name != self.name
            || manifest.version.to_string() != self.version
            || manifest.target.as_deref() != Some(&target)
            || !manifest
                .executable
                .bytes()
                .all(|b| b.is_ascii_alphanumeric() || b == b'-')
        {
            return Err(download_error());
        }
        let signature = asset(&client, format!("{prefix}provider.sig"), 64).await?;
        let binary = asset(
            &client,
            format!("{prefix}{}", manifest.executable_filename()),
            MAX_EXECUTABLE_BYTES,
        )
        .await?;
        Ok(Package {
            id: self.id.clone(),
            release: release.clone(),
            key,
            bytes,
            signature,
            binary,
        })
    }
}

pub(super) struct Package {
    id: String,
    release: String,
    key: [u8; 32],
    bytes: Vec<u8>,
    signature: Vec<u8>,
    binary: Vec<u8>,
}

impl Package {
    pub fn add(self, registry: &ProviderRegistry) -> Result<ProviderEntry, RegistryError> {
        registry.add_pinned(
            &self.id,
            &self.release,
            &self.bytes,
            &self.binary,
            &self.signature,
            &self.key,
        )
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn rejects_webview_release_substitution_before_network_access() {
        let pins = catalog().unwrap();
        assert!(!pins.is_empty());
        for pin in pins {
            assert!(pin.download("untrusted").await.is_err());
        }
    }

    #[tokio::test]
    #[ignore = "downloads the real signed releases from GitHub"]
    async fn installed_releases_resolve_without_any_bundled_provider() {
        tiktools_tls::ensure_default_crypto_provider();
        let state = tempfile::tempdir().unwrap();
        let registry = ProviderRegistry::new(state.path(), None);
        let mut count = 0;
        for pin in catalog().unwrap() {
            let Some(item) = pin.item() else {
                continue;
            };
            let package = pin.download(&item.release).await.unwrap();
            package.add(&registry).unwrap();
            assert_eq!(registry.resolve(&pin.id).unwrap().manifest.id, pin.id);
            count += 1;
        }
        assert!(count > 0);
    }
}
