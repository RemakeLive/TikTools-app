//! Optional Web account for the owner WebView. The desktop Cloud connection
//! (browser login, keychain and sync) never sees these credentials or sessions.
mod password;

use reqwest::StatusCode;
use serde::Deserialize;
use serde_json::{json, Value};
use std::{sync::Arc, time::Duration};
use tiktools_control_api::{ApiError, RpcId, RpcResponse};
use tiktools_minimal_cloud::{
    Authentication, Backend, Client, Credentials, DesktopGoogle, Error, Session,
};
use tokio::{sync::Mutex, time::Instant};

pub(super) fn handles(request: &Value) -> bool {
    request["method"]
        .as_str()
        .is_some_and(|method| method.starts_with("ui.webAccount."))
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct SignIn {
    email: String,
    password: String,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Empty {}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct GoogleBegin {
    locale: String,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct GoogleComplete {
    code: String,
}

#[derive(Deserialize)]
#[serde(tag = "method", content = "params")]
enum Command {
    #[serde(rename = "ui.webAccount.login")]
    Login(SignIn),
    #[serde(rename = "ui.webAccount.register")]
    Register(SignIn),
    #[serde(rename = "ui.webAccount.passwordOptions")]
    PasswordOptions(Empty),
    #[serde(rename = "ui.webAccount.passwordRequest")]
    PasswordRequest(password::Request),
    #[serde(rename = "ui.webAccount.passwordReset")]
    PasswordReset(password::Reset),
    #[serde(rename = "ui.webAccount.passwordChange")]
    PasswordChange(password::Change),
    #[serde(rename = "ui.webAccount.googleBegin")]
    GoogleBegin(GoogleBegin),
    #[serde(rename = "ui.webAccount.googleComplete")]
    GoogleComplete(GoogleComplete),
    #[serde(rename = "ui.webAccount.googleCancel")]
    GoogleCancel(Empty),
    #[serde(rename = "ui.webAccount.status")]
    Status(Empty),
    #[serde(rename = "ui.webAccount.documents")]
    Documents(Empty),
    #[serde(rename = "ui.webAccount.logout")]
    Logout(Empty),
}

struct Active {
    client: Client,
    email: String,
}

struct PendingGoogle {
    handoff: DesktopGoogle,
    expires: Instant,
    cleanup: tokio::task::JoinHandle<()>,
}

impl Drop for PendingGoogle {
    fn drop(&mut self) {
        self.cleanup.abort();
    }
}

#[derive(Default)]
struct State {
    active: Option<Active>,
    pending: Option<PendingGoogle>,
}

pub(super) struct WebAccount {
    backend: Option<Backend>,
    state: Arc<Mutex<State>>,
    launch: fn(&str) -> std::io::Result<()>,
}

impl Default for WebAccount {
    fn default() -> Self {
        #[cfg(not(feature = "e2e-cloud-origin"))]
        let backend =
            Backend::authenticated("https://tiktools-web-api-production.up.railway.app").ok();
        // An absent or invalid port on a test build must never send a fixture
        // account to production. No origin comes from the page or old Cloud.
        #[cfg(feature = "e2e-cloud-origin")]
        let backend = std::env::var("TIKTOOLS_E2E_WEB_ACCOUNT_PORT")
            .ok()
            .and_then(|port| port.parse::<std::num::NonZeroU16>().ok())
            .and_then(|port| Backend::authenticated(&format!("http://127.0.0.1:{port}")).ok());
        Self {
            backend,
            state: Arc::default(),
            #[cfg(not(any(test, feature = "e2e-cloud-origin")))]
            launch: crate::app::open_browser,
            #[cfg(any(test, feature = "e2e-cloud-origin"))]
            launch: |_| Err(std::io::ErrorKind::Unsupported.into()),
        }
    }
}

impl WebAccount {
    pub(super) async fn execute(&self, request: Value) -> RpcResponse {
        let id = RpcId::extract(&request);
        if id == RpcId::Null || request["jsonrpc"] != "2.0" || !request["params"].is_object() {
            return RpcResponse::error(id, invalid());
        }
        // Never forward a deserializer message. It could quote a submitted value.
        let Ok(command) = serde_json::from_value(request) else {
            return RpcResponse::error(id, invalid());
        };
        match self.run(command).await {
            Ok(data) => RpcResponse::success(id, data),
            Err(error) => RpcResponse::error(id, error),
        }
    }

    fn google_begin(&self, locale: &str) -> Result<PendingGoogle, ApiError> {
        if !matches!(locale, "en" | "es" | "pt" | "fr" | "ja" | "zh") {
            return Err(invalid());
        }
        let backend = self.backend.clone().ok_or_else(unavailable)?;
        let handoff = DesktopGoogle::new(backend).map_err(account_error)?;
        let challenge = handoff.challenge();
        let url = format!(
            "https://remakelive.stream/studio/app/login.html?locale={locale}#desktop-google={challenge}"
        );
        (self.launch)(&url).map_err(|_| unavailable())?;

        // Drop idle verifiers even when the account panel is never reopened.
        let expires = Instant::now() + Duration::from_secs(5 * 60);
        let state = Arc::downgrade(&self.state);
        let cleanup = tokio::spawn(async move {
            tokio::time::sleep_until(expires).await;
            if let Some(state) = state.upgrade() {
                let mut state = state.lock().await;
                if state
                    .pending
                    .as_ref()
                    .is_some_and(|attempt| attempt.expires <= Instant::now())
                {
                    state.pending = None;
                }
            }
        });
        Ok(PendingGoogle {
            handoff,
            expires,
            cleanup,
        })
    }

    async fn run(&self, command: Command) -> Result<Value, ApiError> {
        // Never queue passwords or let overlapping sign-ins replace a session.
        let mut state = self.state.try_lock().map_err(|_| {
            ApiError::new(
                "account_busy",
                "A web account request is already in progress.",
            )
        })?;
        let State {
            active: slot,
            pending,
        } = &mut *state;
        if slot.is_some()
            && matches!(
                command,
                Command::Login(_)
                    | Command::Register(_)
                    | Command::PasswordRequest(_)
                    | Command::PasswordReset(_)
                    | Command::GoogleBegin(_)
                    | Command::GoogleComplete(_)
            )
        {
            return Err(ApiError::new(
                "already_signed_in",
                "Sign out before switching accounts.",
            ));
        }
        let (input, action) = match command {
            Command::PasswordOptions(_) => {
                let has_password = password::has_password(slot).await?;
                // Public provider discovery must not block the next sign-in.
                drop(state);
                return self.password_options(has_password).await;
            }
            Command::PasswordRequest(input) => {
                *pending = None;
                return self.password_request(input).await;
            }
            Command::PasswordReset(input) => {
                *pending = None;
                return self.password_reset(input).await;
            }
            Command::PasswordChange(input) => return password::change(slot, input).await,
            Command::GoogleBegin(input) => {
                *pending = Some(self.google_begin(&input.locale)?);
                return Ok(json!({"started":true}));
            }
            Command::GoogleComplete(input) => {
                let Some(attempt) = pending
                    .as_ref()
                    .filter(|attempt| Instant::now() < attempt.expires)
                else {
                    *pending = None;
                    return Err(invalid_desktop_code());
                };
                let (client, session, email) = attempt
                    .handoff
                    .exchange(&input.code)
                    .await
                    .map_err(|error| match error {
                        Error::InvalidInput | Error::Http(StatusCode::UNAUTHORIZED) => {
                            invalid_desktop_code()
                        }
                        other => account_error(other),
                    })?;
                *pending = None;
                let status = signed_in(&email, session);
                *slot = Some(Active { client, email });
                return Ok(status);
            }
            Command::Login(input) => (input, Authentication::Login),
            Command::Register(input) => (input, Authentication::Register),
            Command::Documents(_) => {
                let Some(active) = slot.as_ref() else {
                    return Ok(signed_out());
                };
                return match active.client.document_summaries().await {
                    Ok(documents) => Ok(json!({ "signedIn": true, "documents": documents })),
                    Err(Error::Http(StatusCode::UNAUTHORIZED)) => {
                        *slot = None;
                        Ok(signed_out())
                    }
                    Err(error) => Err(account_error(error)),
                };
            }
            Command::Status(_) | Command::GoogleCancel(_) => {
                if matches!(command, Command::GoogleCancel(_)) {
                    *pending = None;
                }
                let Some(active) = slot.as_ref() else {
                    return Ok(signed_out());
                };
                return match active.client.session().await {
                    Ok(session) => Ok(signed_in(&active.email, session)),
                    Err(Error::Http(StatusCode::UNAUTHORIZED)) => {
                        *slot = None;
                        Ok(signed_out())
                    }
                    Err(error) => Err(account_error(error)),
                };
            }
            Command::Logout(_) => {
                *pending = None;
                if let Some(active) = slot.take() {
                    match active.client.logout().await {
                        Ok(()) | Err(Error::Http(StatusCode::UNAUTHORIZED)) => {}
                        Err(_) => {
                            return Err(ApiError::new(
                                "logout_unconfirmed",
                                "Signed out locally. Server revocation could not be confirmed.",
                            ))
                        }
                    }
                }
                return Ok(signed_out());
            }
        };
        *pending = None;
        let backend = self.backend.clone().ok_or_else(unavailable)?;
        let email = input.email.trim().to_owned();
        if email.is_empty()
            || email.len() > 320
            || input.password.is_empty()
            || input.password.chars().count() > 128
        {
            return Err(invalid());
        }
        let credentials = Credentials {
            origin: backend.origin().to_owned(),
            email: email.clone(),
            password: input.password,
        };
        let (client, session) = Client::authenticate(backend, credentials, action)
            .await
            .map_err(|error| match (action, error) {
                (Authentication::Login, Error::Http(StatusCode::UNAUTHORIZED)) => {
                    ApiError::new("invalid_credentials", "Check your email and password.")
                }
                (Authentication::Register, Error::Http(StatusCode::NOT_FOUND)) => {
                    ApiError::new("registration_disabled", "Registration is closed.")
                }
                (Authentication::Register, Error::Http(StatusCode::BAD_REQUEST)) => {
                    ApiError::new("invalid_registration", "Unable to create this account.")
                }
                (_, error) => account_error(error),
            })?;
        let status = signed_in(&email, session);
        *slot = Some(Active { client, email });
        Ok(status)
    }
}

fn signed_in(email: &str, session: Session) -> Value {
    json!({
        "signedIn": true,
        "email": email,
        "owner": session.owner,
        "expiresAt": session.expires_at,
    })
}

fn signed_out() -> Value {
    json!({ "signedIn": false })
}

fn invalid() -> ApiError {
    ApiError::invalid_params("Invalid web account request.")
}

fn invalid_desktop_code() -> ApiError {
    ApiError::new(
        "invalid_desktop_code",
        "The sign-in code is invalid or expired.",
    )
}

fn unavailable() -> ApiError {
    ApiError::new("account_unavailable", "Web account service unavailable.")
}

fn account_error(error: Error) -> ApiError {
    match error {
        Error::Http(StatusCode::TOO_MANY_REQUESTS) => {
            ApiError::new("rate_limited", "Too many requests. Please try again later.")
        }
        _ => unavailable(),
    }
}

#[cfg(test)]
mod tests;
