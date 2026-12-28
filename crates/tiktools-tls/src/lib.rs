//! The one process-wide rustls crypto provider for RemakeLive Studio binaries.
//!
//! Libraries never choose a provider. Each application calls
//! [`ensure_default_crypto_provider`] once at startup; the provider it installs
//! is Ring when the application's `ring` feature is enabled.

/// Installs the provider compiled into this build, unless one is already
/// installed.
///
/// Does nothing when the Ring feature is disabled, so libraries can call
/// it defensively without choosing a provider themselves.
pub fn ensure_default_crypto_provider() {
    if rustls::crypto::CryptoProvider::get_default().is_none() {
        #[cfg(feature = "ring")]
        #[allow(deprecated)]
        {
            let _ = rustls::crypto::ring::default_provider().install_default();
        }
    }
}
