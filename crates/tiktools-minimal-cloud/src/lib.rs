//! Experimental native client for the minimal cloud API.
mod backend;
pub use backend::Backend;
mod contract;
pub use contract::*;
mod desktop_google;
pub use desktop_google::DesktopGoogle;
mod password;

use reqwest::{header::HeaderValue, RequestBuilder, StatusCode};
use serde::{de::DeserializeOwned, Deserialize, Serialize};
use std::{num::NonZeroU16, time::Duration};

#[derive(Debug, thiserror::Error, PartialEq)]
pub enum Error {
    #[error("invalid cloud configuration")]
    Configuration,
    #[error("invalid document ID or revision")]
    InvalidInput,
    #[error("cloud transport failed")]
    Transport,
    #[error("unexpected cloud response")]
    Protocol,
    #[error("cloud returned {0}")]
    Http(StatusCode),
}

impl Error {
    /// For a submitted mutation, read back state before deciding whether to retry.
    pub fn uncertain_write(&self) -> bool {
        match self {
            Self::Transport | Self::Protocol => true,
            Self::Http(status) => {
                status.is_server_error() || *status == StatusCode::REQUEST_TIMEOUT
            }
            Self::Configuration | Self::InvalidInput => false,
        }
    }
}

fn contains_secret(value: &serde_json::Value, token: &str) -> bool {
    use serde_json::Value;
    match value {
        Value::String(text) => text.contains(token),
        Value::Array(items) => items.iter().any(|item| contains_secret(item, token)),
        Value::Object(fields) => fields
            .iter()
            .any(|(key, item)| key.contains(token) || contains_secret(item, token)),
        _ => false,
    }
}

/// Origin belongs to the credentials and must match the selected server.
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Credentials {
    pub origin: String,
    pub email: String,
    pub password: String,
}

/// Creating an account always requires an explicit request. A failed login
/// never attempts registration.
#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Authentication {
    Login,
    Register,
}

#[derive(Deserialize, Serialize, PartialEq)]
#[serde(deny_unknown_fields)]
pub struct Session {
    pub owner: String,
    pub expires_at: u64,
}

/// Portable account inventory. A desktop release can show metadata even for
/// newer document schemas without accepting them for edits or backup restore.
#[derive(Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct DocumentSummary {
    pub id: String,
    pub revision: u64,
    #[serde(rename = "document", skip_serializing)]
    _document: serde::de::IgnoredAny,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct SignedIn {
    owner: String,
    expires_at: u64,
    token: String,
}

pub struct Client {
    http: reqwest::Client,
    origin: String,
    authorization: Option<HeaderValue>,
    owner: Option<String>,
}

fn bearer(token: &str) -> Result<HeaderValue, Error> {
    if token.is_empty() || token.len() > 4096 || !token.bytes().all(|b| b.is_ascii_graphic()) {
        return Err(Error::Protocol);
    }
    let mut value =
        HeaderValue::from_str(&format!("Bearer {token}")).map_err(|_| Error::Protocol)?;
    value.set_sensitive(true);
    Ok(value)
}

impl Client {
    /// Private automation profile only. No login or fallback.
    pub fn local(port: NonZeroU16, token: &str) -> Result<Self, Error> {
        if token.len() != 64
            || !token
                .bytes()
                .all(|b| b.is_ascii_digit() || matches!(b, b'a'..=b'f'))
        {
            return Err(Error::Configuration);
        }
        let mut client = Self::transport(&format!("http://127.0.0.1:{port}"))?;
        client.authorization = Some(bearer(token)?);
        Ok(client)
    }

    /// The only credential-free mode requires explicit loopback selection.
    pub async fn connect(
        backend: Backend,
        credentials: Option<Credentials>,
    ) -> Result<Self, Error> {
        match (backend.requires_login(), credentials) {
            (false, None) => Self::transport(backend.origin()),
            (true, Some(login)) => Self::authenticate(backend, login, Authentication::Login)
                .await
                .map(|(client, _)| client),
            _ => Err(Error::Configuration),
        }
    }

    /// Return the server's initial session alongside the private bearer handle.
    /// Later calls to `session` check that the server still recognizes this owner.
    pub async fn authenticate(
        backend: Backend,
        credentials: Credentials,
        action: Authentication,
    ) -> Result<(Self, Session), Error> {
        if Backend::authenticated(&credentials.origin)? != backend {
            return Err(Error::Configuration);
        }
        let client = Self::transport(backend.origin())?;
        let endpoint = match action {
            Authentication::Login => "session",
            Authentication::Register => "register",
        };
        let request = client
            .http
            .post(format!("{}/{endpoint}", client.origin))
            .json(&serde_json::json!({"email":credentials.email,"password":credentials.password}));
        let signed: SignedIn = client.json(request).await?;
        client.accept_session(signed)
    }

    fn accept_session(mut self, signed: SignedIn) -> Result<(Self, Session), Error> {
        if !signed.owner.starts_with("u-")
            || signed.owner.contains(&signed.token)
            || signed.expires_at == 0
        {
            return Err(Error::Protocol);
        }
        self.authorization = Some(bearer(&signed.token)?);
        self.owner = Some(signed.owner.clone());
        Ok((
            self,
            Session {
                owner: signed.owner,
                expires_at: signed.expires_at,
            },
        ))
    }

    pub async fn session(&self) -> Result<Session, Error> {
        let owner = self.owner.as_ref().ok_or(Error::Configuration)?;
        let session: Session = self
            .json(self.http.get(format!("{}/session", self.origin)))
            .await?;
        if &session.owner != owner || session.expires_at == 0 {
            return Err(Error::Protocol);
        }
        Ok(session)
    }

    /// Consume the handle even if the server cannot confirm revocation.
    pub async fn logout(self) -> Result<(), Error> {
        if self.owner.is_none() {
            return Err(Error::Configuration);
        }
        self.send(
            self.http.delete(format!("{}/session", self.origin)),
            StatusCode::NO_CONTENT,
        )
        .await?;
        Ok(())
    }

    fn transport(origin: &str) -> Result<Self, Error> {
        if rustls::crypto::CryptoProvider::get_default().is_none() {
            return Err(Error::Configuration);
        }
        let http = reqwest::Client::builder()
            .no_proxy()
            .redirect(reqwest::redirect::Policy::none())
            .retry(reqwest::retry::never())
            .timeout(Duration::from_secs(5))
            .build()
            .map_err(|_| Error::Configuration)?;
        Ok(Self {
            http,
            origin: format!("{origin}/v1"),
            authorization: None,
            owner: None,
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
        let request = match &self.authorization {
            Some(header) => request.header(reqwest::header::AUTHORIZATION, header.clone()),
            None => request,
        };
        let response = request.send().await.map_err(|_| Error::Transport)?;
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
        // Check decoded strings, including Unicode escapes. Deserialize the original
        // bytes separately so duplicate fields still fail strict typed decoding.
        if let Some(header) = &self.authorization {
            let token = header
                .to_str()
                .map_err(|_| Error::Protocol)?
                .strip_prefix("Bearer ")
                .ok_or(Error::Protocol)?;
            let value = serde_json::from_slice(&bytes).map_err(|_| Error::Protocol)?;
            if contains_secret(&value, token) {
                return Err(Error::Protocol);
            }
        }
        serde_json::from_slice(&bytes).map_err(|_| Error::Protocol)
    }

    pub async fn list(&self) -> Result<Vec<Record>, Error> {
        self.json(self.http.get(format!("{}/documents", self.origin)))
            .await
    }

    pub async fn document_summaries(&self) -> Result<Vec<DocumentSummary>, Error> {
        let rows: Vec<DocumentSummary> = self
            .json(self.http.get(format!("{}/documents", self.origin)))
            .await?;
        let mut ids = std::collections::HashSet::new();
        if rows.len() > 64
            || rows.iter().any(|row| {
                self.document_url(&row.id).is_err()
                    || !(1..=9_007_199_254_740_991).contains(&row.revision)
                    || !ids.insert(&row.id)
            })
        {
            return Err(Error::Protocol);
        }
        Ok(rows)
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

    /// Restore one selected checkpoint record over the expected live revision.
    /// The server authenticates the entire envelope against the current owner.
    pub async fn restore(&self, id: &str, restore: &Restore) -> Result<Record, Error> {
        if !(1..9_007_199_254_740_991).contains(&restore.expected_revision)
            || !(1..=9_007_199_254_740_991).contains(&restore.source_revision)
        {
            return Err(Error::InvalidInput);
        }
        if self
            .owner
            .as_ref()
            .is_some_and(|owner| owner != &restore.backup.snapshot.owner)
        {
            return Err(Error::InvalidInput);
        }
        let source = restore
            .backup
            .snapshot
            .records
            .iter()
            .find(|record| record.id == id && record.revision == restore.source_revision)
            .ok_or(Error::InvalidInput)?;
        let record: Record = self
            .json(self.http.post(self.document_url(id)?).json(restore))
            .await?;
        if record.id != id
            || record.revision != restore.expected_revision + 1
            || record.document != source.document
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
        let backup: Backup = self
            .json(self.http.get(format!("{}/backup", self.origin)))
            .await?;
        if self
            .owner
            .as_ref()
            .is_some_and(|owner| owner != &backup.snapshot.owner)
        {
            return Err(Error::Protocol);
        }
        Ok(backup)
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
        assert!(client.authorization.as_ref().unwrap().is_sensitive());
        let origin = "http://127.0.0.1:3000";
        for target in [
            Backend::default(),
            Backend::authenticated("http://127.0.0.1:3001").unwrap(),
            Backend::single_owner(origin).unwrap(),
        ] {
            let credentials = || Credentials {
                origin: origin.into(),
                email: String::new(),
                password: String::new(),
            };
            assert!(matches!(
                Client::connect(target.clone(), Some(credentials())).await,
                Err(Error::Configuration)
            ));
            assert!(matches!(
                Client::authenticate(target, credentials(), Authentication::Register).await,
                Err(Error::Configuration)
            ));
        }
        assert!(matches!(
            Client::connect(Backend::default(), None).await,
            Err(Error::Configuration)
        ));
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

    #[tokio::test]
    async fn login_does_not_follow_redirects() {
        use tokio::{
            io::{AsyncReadExt, AsyncWriteExt},
            net::TcpListener,
        };
        tiktools_tls::ensure_default_crypto_provider();
        let server = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let origin = format!("http://{}", server.local_addr().unwrap());
        let redirect = tokio::spawn(async move {
            let (mut socket, _) = server.accept().await.unwrap();
            let mut buf = [0; 2048];
            let n = socket.read_exact(&mut buf[..18]).await.unwrap();
            assert!(buf[..n].starts_with(b"POST /v1/session "));
            socket.write_all(b"HTTP/1.1 307 Temporary Redirect\r\nLocation: http://127.0.0.1:1/other\r\nContent-Length: 0\r\n\r\n").await.unwrap();
        });
        let target = Backend::authenticated(&origin).unwrap();
        let credentials = Credentials {
            origin,
            email: "example@example.invalid".into(),
            password: "fixture".into(),
        };
        assert_eq!(
            Client::connect(target, Some(credentials)).await.err(),
            Some(Error::Http(StatusCode::TEMPORARY_REDIRECT))
        );
        redirect.await.unwrap();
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
