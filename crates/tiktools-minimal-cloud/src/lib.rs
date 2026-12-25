//! Experimental native client for a trusted local minimal-cloud process.
mod contract;
pub use contract::*;

use reqwest::{header::HeaderValue, RequestBuilder, StatusCode};
use serde::de::DeserializeOwned;
use std::{num::NonZeroU16, time::Duration};

#[derive(Debug, thiserror::Error, PartialEq)]
pub enum Error {
    #[error("invalid local cloud configuration")]
    Configuration,
    #[error("invalid document ID or revision")]
    InvalidInput,
    #[error("local cloud transport failed")]
    Transport,
    #[error("unexpected local cloud response")]
    Protocol,
    #[error("local cloud returned {0}")]
    Http(StatusCode),
}

pub struct Client {
    http: reqwest::Client,
    origin: String,
    authorization: HeaderValue,
}

impl Client {
    /// Call the application's TLS provider setup before constructing a client.
    pub fn local(port: NonZeroU16, token: &str) -> Result<Self, Error> {
        if token.len() != 64
            || !token
                .bytes()
                .all(|b| b.is_ascii_digit() || matches!(b, b'a'..=b'f'))
            || rustls::crypto::CryptoProvider::get_default().is_none()
        {
            return Err(Error::Configuration);
        }
        let mut authorization =
            HeaderValue::from_str(&format!("Bearer {token}")).map_err(|_| Error::Configuration)?;
        authorization.set_sensitive(true);
        let http = reqwest::Client::builder()
            .no_proxy()
            .redirect(reqwest::redirect::Policy::none())
            .retry(reqwest::retry::never())
            .timeout(Duration::from_secs(5))
            .build()
            .map_err(|_| Error::Configuration)?;
        Ok(Self {
            http,
            origin: format!("http://127.0.0.1:{port}/v1"),
            authorization,
        })
    }

    fn document_url(&self, id: &str) -> Result<String, Error> {
        if id.len() > 64
            || !id.starts_with(|c: char| c.is_ascii_lowercase())
            || !id
                .bytes()
                .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-')
        {
            return Err(Error::InvalidInput);
        }
        Ok(format!("{}/documents/{id}", self.origin))
    }

    async fn send(
        &self,
        request: RequestBuilder,
        expected: StatusCode,
    ) -> Result<reqwest::Response, Error> {
        let response = request
            .header(reqwest::header::AUTHORIZATION, self.authorization.clone())
            .send()
            .await
            .map_err(|_| Error::Transport)?;
        match response.status() {
            status if status == expected => Ok(response),
            status if status.is_success() => Err(Error::Protocol),
            status => Err(Error::Http(status)),
        }
    }

    async fn json<T: DeserializeOwned>(&self, request: RequestBuilder) -> Result<T, Error> {
        let mut response = self.send(request, StatusCode::OK).await?;
        let mut bytes = Vec::new();
        while let Some(chunk) = response.chunk().await.map_err(|_| Error::Transport)? {
            if bytes.len() + chunk.len() > 4 * 1024 * 1024 {
                return Err(Error::Protocol);
            }
            bytes.extend_from_slice(&chunk);
        }
        serde_json::from_slice(&bytes).map_err(|_| Error::Protocol)
    }

    pub async fn list(&self) -> Result<Vec<Record>, Error> {
        self.json(self.http.get(format!("{}/documents", self.origin)))
            .await
    }

    pub async fn get(&self, id: &str) -> Result<Record, Error> {
        let record: Record = self.json(self.http.get(self.document_url(id)?)).await?;
        if record.id != id {
            return Err(Error::Protocol);
        }
        Ok(record)
    }

    pub async fn put(&self, id: &str, write: &Write) -> Result<Record, Error> {
        if write.expected_revision >= 9_007_199_254_740_991 {
            return Err(Error::InvalidInput);
        }
        let record: Record = self
            .json(self.http.put(self.document_url(id)?).json(write))
            .await?;
        if record.id != id
            || !(1..=9_007_199_254_740_991).contains(&record.revision)
            || (write.expected_revision != 0 && record.revision != write.expected_revision + 1)
            || record.document != write.document
        {
            return Err(Error::Protocol);
        }
        Ok(record)
    }

    pub async fn delete(&self, id: &str, expected_revision: u64) -> Result<(), Error> {
        if !(1..=9_007_199_254_740_991).contains(&expected_revision) {
            return Err(Error::InvalidInput);
        }
        self.send(
            self.http
                .delete(self.document_url(id)?)
                .query(&[("expected_revision", expected_revision)]),
            StatusCode::NO_CONTENT,
        )
        .await?;
        Ok(())
    }

    pub async fn export(&self) -> Result<Backup, Error> {
        self.json(self.http.get(format!("{}/backup", self.origin)))
            .await
    }

    /// Only the destination server can authenticate the envelope.
    pub async fn import(&self, backup: &Backup) -> Result<(), Error> {
        self.send(
            self.http
                .post(format!("{}/backup", self.origin))
                .json(backup),
            StatusCode::CREATED,
        )
        .await?;
        Ok(())
    }

    /// Display only. No signature, artifact or installation authority.
    pub async fn catalog(&self) -> Result<Vec<Listing>, Error> {
        self.json(self.http.get(format!("{}/catalog", self.origin)))
            .await
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn local_boundary() {
        tiktools_tls::ensure_default_crypto_provider();
        let port = NonZeroU16::MIN;
        for bad in ["", "unexpected", &"A".repeat(64), &"0".repeat(63)] {
            assert!(matches!(
                Client::local(port, bad),
                Err(Error::Configuration)
            ));
        }
        let client = Client::local(port, &"a".repeat(64)).unwrap();
        assert!(client.authorization.is_sensitive());
        assert_eq!(
            client.document_url("desktop-1").unwrap(),
            "http://127.0.0.1:1/v1/documents/desktop-1"
        );
        for id in ["", "../backup", "a/b", "a?b", "a%23", "A", &"a".repeat(65)] {
            assert_eq!(client.document_url(id), Err(Error::InvalidInput));
        }
        for revision in [0, 9_007_199_254_740_992] {
            assert_eq!(
                client.delete("item", revision).await,
                Err(Error::InvalidInput)
            );
        }
    }

    #[test]
    fn rejects_unknown_versions_and_private_fields() {
        for body in [
            r#"{"schema":"note/v2","text":"ok"}"#,
            r#"{"schema":"variable/v1","name":"x","value":1,"secret":true}"#,
            r#"{"schema":"variable/v1","name":"x","value":1.5}"#,
            r#"{"schema":"preferences/v1","theme":"dark","reducedMotion":false}"#,
        ] {
            assert!(serde_json::from_str::<Document>(body).is_err());
        }
        assert!(serde_json::from_str::<Backup>(
            r#"{"schema":"backup/v1","snapshot":{"owner":"x","records":[]},"mac":"x"}"#
        )
        .is_err());
    }
}
