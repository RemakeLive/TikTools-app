//! Browser handoff bound to one native verifier and one authenticated backend.
use super::{Backend, Client, Error, Session, SignedIn};
use ring::{
    digest::{digest, SHA256},
    rand::{SecureRandom, SystemRandom},
};
use serde::{Deserialize, Serialize};
use std::fmt::Write;

/// Only the challenge can leave the native process before exchange.
/// Never serialize this value into IPC or derive Debug for it.
pub struct DesktopGoogle {
    backend: Backend,
    verifier: String,
}

#[derive(Serialize)]
struct Exchange<'a> {
    code: &'a str,
    verifier: &'a str,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct GoogleSession {
    email: String,
    owner: String,
    token: String,
    expires_at: u64,
}

fn hex(bytes: &[u8]) -> String {
    let mut encoded = String::with_capacity(bytes.len() * 2);
    for byte in bytes {
        write!(&mut encoded, "{byte:02x}").expect("writing to a String cannot fail");
    }
    encoded
}

impl DesktopGoogle {
    pub fn new(backend: Backend) -> Result<Self, Error> {
        if !backend.requires_login() {
            return Err(Error::Configuration);
        }
        let mut bytes = [0; 32];
        SystemRandom::new()
            .fill(&mut bytes)
            .map_err(|_| Error::Configuration)?;
        Ok(Self {
            backend,
            verifier: hex(&bytes),
        })
    }

    pub fn challenge(&self) -> String {
        hex(digest(&SHA256, self.verifier.as_bytes()).as_ref())
    }

    /// The desktop host owns cancellation, expiry and explicit retries.
    pub async fn exchange(&self, code: &str) -> Result<(Client, Session, String), Error> {
        if code.len() != 32
            || !code
                .bytes()
                .all(|b| b.is_ascii_digit() || matches!(b, b'a'..=b'f'))
        {
            return Err(Error::InvalidInput);
        }
        let client = Client::transport(self.backend.origin())?;
        let request = client
            .http
            .post(format!("{}/google/desktop/exchange", client.origin))
            .json(&Exchange {
                code,
                verifier: &self.verifier,
            });
        let GoogleSession {
            email,
            owner,
            token,
            expires_at,
        } = client.json(request).await?;
        if email.len() > 320
            || !email.contains('@')
            || email.chars().any(|c| c.is_control() || c.is_whitespace())
            || email.contains(&token)
            || [code, self.verifier.as_str()]
                .iter()
                .any(|secret| email.contains(*secret) || owner.contains(*secret))
        {
            return Err(Error::Protocol);
        }
        let (client, session) = client.accept_session(SignedIn {
            owner,
            token,
            expires_at,
        })?;
        Ok((client, session, email))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn challenge_hashes_the_lowercase_hex_text_and_requires_an_authenticated_backend() {
        let handoff = DesktopGoogle {
            backend: Backend::default(),
            verifier: hex(&[0; 32]),
        };
        assert_eq!(
            handoff.challenge(),
            "60e05bd1b195af2f94112fa7197a5c88289058840ce7c6df9693756bc6250f55"
        );
        let local = Backend::single_owner("http://127.0.0.1:3001").unwrap();
        assert!(matches!(
            DesktopGoogle::new(local),
            Err(Error::Configuration)
        ));
    }
}
