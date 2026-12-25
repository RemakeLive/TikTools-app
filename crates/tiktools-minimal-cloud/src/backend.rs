//! Explicit target selection. Never read ambient overrides or the account store.
use crate::Error;
use tiktools_cloud_auth::{normalize_cloud_origin, DEFAULT_CLOUD_ORIGIN};

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Backend {
    origin: String,
    local_only: bool,
}

impl Default for Backend {
    fn default() -> Self {
        Self {
            origin: DEFAULT_CLOUD_ORIGIN.to_owned(),
            local_only: false,
        }
    }
}

impl Backend {
    pub fn authenticated(origin: &str) -> Result<Self, Error> {
        let (_, authority) = origin.split_once("://").ok_or(Error::Configuration)?;
        let authority = authority.strip_suffix('/').unwrap_or(authority);
        if authority.is_empty()
            || authority.contains(['/', '@', '\\', '%'])
            || authority.ends_with(':')
            || origin.chars().any(|c| c.is_control() || c.is_whitespace())
        {
            return Err(Error::Configuration);
        }
        let origin = normalize_cloud_origin(origin).ok_or(Error::Configuration)?;
        let url = url::Url::parse(&origin).map_err(|_| Error::Configuration)?;
        if url.port() == Some(0) {
            return Err(Error::Configuration);
        }
        if let Some(host @ ("127.0.0.1" | "[::1]")) = url.host_str() {
            // Reject URL parser aliases such as 127.1 or integer IPv4.
            if authority != host
                && !authority
                    .strip_prefix(host)
                    .is_some_and(|suffix| suffix.starts_with(':'))
            {
                return Err(Error::Configuration);
            }
        }
        Ok(Self {
            origin,
            local_only: false,
        })
    }

    pub fn single_owner(origin: &str) -> Result<Self, Error> {
        let mut backend = Self::authenticated(origin)?;
        let url = url::Url::parse(&backend.origin).map_err(|_| Error::Configuration)?;
        if !matches!(url.host_str(), Some("127.0.0.1" | "[::1]")) {
            return Err(Error::Configuration);
        }
        backend.local_only = true;
        Ok(backend)
    }

    pub fn origin(&self) -> &str {
        &self.origin
    }
    pub fn requires_login(&self) -> bool {
        !self.local_only
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn explicit_origins() {
        assert_eq!(Backend::default().origin(), DEFAULT_CLOUD_ORIGIN);
        assert!(Backend::default().requires_login());
        assert_eq!(
            Backend::authenticated("https://EXAMPLE.test:443/")
                .unwrap()
                .origin(),
            "https://example.test"
        );
        for bad in [
            "",
            "http://example.test",
            "http://localhost",
            "http://127.1",
            "http://2130706433",
            "https://example.test:0",
            "https://example.test:",
            "https://@example.test",
            "https://a:b@example.test",
            "https://example.test?",
            "https://example.test/#",
            "https://example.test/..",
            "https://example.test/a",
            "https://example.test\\path",
            "https:///example.test",
            "https://example.test\n",
        ] {
            assert!(Backend::authenticated(bad).is_err(), "{bad}");
        }
        for bad in [
            DEFAULT_CLOUD_ORIGIN,
            "https://example.test",
            "https://127.0.0.1.example.test",
            "https://localhost",
        ] {
            assert!(Backend::single_owner(bad).is_err());
        }
        for good in [
            "http://127.0.0.1:3000",
            "http://[::1]:4500/",
            "http://[::1]",
        ] {
            assert!(!Backend::single_owner(good).unwrap().requires_login());
        }
    }
}
