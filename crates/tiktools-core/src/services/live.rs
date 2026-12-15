#[cfg(not(feature = "provider-runtime"))]
use std::sync::atomic::{AtomicBool, Ordering};

#[cfg(feature = "provider-runtime")]
use std::sync::Arc;

#[cfg(feature = "provider-runtime")]
use tiktools_provider_host::{
    ConnectRequest, ConnectionInfo, ProviderClient, ProviderConfig, ProviderError,
};

/// Owns the live transport without exposing a desktop or WebView type.
pub struct LiveService {
    #[cfg(not(feature = "provider-runtime"))]
    connected: AtomicBool,
    #[cfg(feature = "provider-runtime")]
    client: Arc<ProviderClient>,
    #[cfg(all(test, feature = "provider-runtime"))]
    snapshot_override: std::sync::RwLock<Option<tiktools_provider_host::ConnectionSnapshot>>,
}

impl Default for LiveService {
    fn default() -> Self {
        Self::new()
    }
}

impl LiveService {
    pub fn new() -> Self {
        #[cfg(feature = "provider-runtime")]
        {
            Self::for_profile(&crate::paths::AppPaths::from_environment())
        }
        #[cfg(not(feature = "provider-runtime"))]
        {
            Self::with_native_config(NativeConfig)
        }
    }

    #[cfg(feature = "provider-runtime")]
    pub(crate) fn for_profile(paths: &crate::paths::AppPaths) -> Self {
        Self::with_native_config(Self::profile_config(&paths.data, |key| {
            std::env::var_os(key)
        }))
    }

    #[cfg(feature = "provider-runtime")]
    fn profile_config(
        data: &std::path::Path,
        read: impl Fn(&str) -> Option<std::ffi::OsString>,
    ) -> ProviderConfig {
        let mut config = ProviderConfig {
            state_root: data.join("providers"),
            bundled_root: crate::paths::bundled_provider_root(),
            provider_id: crate::live_platforms::TIKTOK_PROVIDER_ID.into(),
            ..Default::default()
        };
        // Compatibility settings apply exclusively to the creator adapter.
        for key in [
            "TIKTOOLS_TIKTOK_SIGNING_BUNDLE",
            "TIKTOOLS_TIKTOK_BUNDLE_URL",
            "TIKTOOLS_TIKTOK_BUNDLE_SHA256",
        ] {
            if let Some(value) = read(key) {
                config.environment.insert(key, value);
            }
        }
        config.environment.insert(
            "TIKTOOLS_TIKTOK_BUNDLE_CACHE",
            data.join("webmssdk.js").into_os_string(),
        );
        config
    }

    #[cfg(feature = "provider-runtime")]
    pub fn with_native_config(config: ProviderConfig) -> Self {
        Self {
            client: Arc::new(ProviderClient::new(config)),
            #[cfg(test)]
            snapshot_override: std::sync::RwLock::new(None),
        }
    }

    #[cfg(not(feature = "provider-runtime"))]
    pub fn with_native_config(_config: NativeConfig) -> Self {
        Self {
            connected: AtomicBool::new(false),
        }
    }

    pub fn is_connected(&self) -> bool {
        #[cfg(feature = "provider-runtime")]
        {
            self.connection_snapshot().state == tiktools_provider_host::ConnectionState::Connected
        }
        #[cfg(not(feature = "provider-runtime"))]
        {
            self.connected.load(Ordering::Acquire)
        }
    }

    #[cfg(feature = "provider-runtime")]
    pub fn subscribe(
        &self,
    ) -> tokio::sync::broadcast::Receiver<tiktools_provider_host::ClientEvent> {
        self.client.subscribe()
    }

    #[cfg(feature = "provider-runtime")]
    pub(crate) fn subscribe_stamped_with_loss(&self) -> tiktools_provider_host::TrackedReceiver {
        self.client.subscribe_stamped_with_loss()
    }

    #[cfg(feature = "provider-runtime")]
    pub fn connection_snapshot(&self) -> tiktools_provider_host::ConnectionSnapshot {
        #[cfg(test)]
        if let Some(snapshot) = *self.snapshot_override.read().unwrap() {
            return snapshot;
        }
        self.client.connection_snapshot()
    }

    #[cfg(all(test, feature = "provider-runtime"))]
    pub(crate) fn set_connection_snapshot_for_test(
        &self,
        snapshot: tiktools_provider_host::ConnectionSnapshot,
    ) {
        *self.snapshot_override.write().unwrap() = Some(snapshot);
    }

    #[cfg(feature = "provider-runtime")]
    pub async fn connect(&self, request: ConnectRequest) -> Result<ConnectionInfo, ProviderError> {
        self.client
            .connect_generation(request)
            .await
            .map(|(_, info)| info)
    }

    #[cfg(feature = "provider-runtime")]
    pub(crate) async fn connect_generation(
        &self,
        request: ConnectRequest,
    ) -> Result<(u64, ConnectionInfo), ProviderError> {
        self.client.connect_generation(request).await
    }
    #[cfg(feature = "provider-runtime")]
    pub(crate) async fn pick_generation(
        &self,
        session_cookie: String,
    ) -> Result<(u64, ConnectionInfo), ProviderError> {
        self.client.pick_generation(session_cookie).await
    }

    #[cfg(feature = "provider-runtime")]
    pub async fn live_channels_page(
        &self,
        session_cookie: &str,
        keyword: &str,
        offset: usize,
    ) -> Result<
        Vec<tiktools_provider_host::discovery::LiveRoom>,
        tiktools_provider_host::discovery::DiscoveryFailure,
    > {
        self.client
            .live_channels_page(session_cookie, keyword, offset)
            .await
    }

    #[cfg(feature = "provider-runtime")]
    pub async fn creator_live_room(&self, creator: &str) -> Result<Option<String>, ProviderError> {
        self.client.creator_live_room(creator).await
    }

    #[cfg(feature = "provider-runtime")]
    pub(crate) async fn finish_stream(&self) -> Result<(), ProviderError> {
        self.client.finish_stream().await
    }

    pub async fn disconnect(&self) {
        #[cfg(feature = "provider-runtime")]
        if let Err(error) = self.client.disconnect().await {
            tracing::debug!(%error, "native TikTok client disconnect failed");
        }
        #[cfg(not(feature = "provider-runtime"))]
        self.connected.store(false, Ordering::Release);
    }
}

#[cfg(not(feature = "provider-runtime"))]
#[derive(Default)]
pub struct NativeConfig;

#[cfg(all(test, feature = "provider-runtime"))]
#[test]
fn creator_profile_forwards_url_and_pin_together() {
    let config = LiveService::profile_config(std::path::Path::new("fixture"), |key| match key {
        "TIKTOOLS_TIKTOK_BUNDLE_URL" => Some("https://example.invalid/custom.js".into()),
        "TIKTOOLS_TIKTOK_BUNDLE_SHA256" => Some("a".repeat(64).into()),
        _ => None,
    });
    assert_eq!(
        config.environment["TIKTOOLS_TIKTOK_BUNDLE_URL"],
        "https://example.invalid/custom.js"
    );
    assert_eq!(
        config.environment["TIKTOOLS_TIKTOK_BUNDLE_SHA256"],
        std::ffi::OsString::from("a".repeat(64))
    );
}
