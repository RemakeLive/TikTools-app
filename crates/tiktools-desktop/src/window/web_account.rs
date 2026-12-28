//! Optional Web account for the owner WebView. The desktop Cloud connection
//! (browser login, keychain and sync) never sees these credentials or sessions.
use reqwest::StatusCode;
use serde::Deserialize;
use serde_json::{json, Value};
use tiktools_control_api::{ApiError, RpcId, RpcResponse};
use tiktools_minimal_cloud::{Authentication, Backend, Client, Credentials, Error, Session};
use tokio::sync::Mutex;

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
#[serde(tag = "method", content = "params")]
enum Command {
    #[serde(rename = "ui.webAccount.login")]
    Login(SignIn),
    #[serde(rename = "ui.webAccount.register")]
    Register(SignIn),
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

pub(super) struct WebAccount {
    backend: Option<Backend>,
    active: Mutex<Option<Active>>,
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
            active: Mutex::new(None),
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

    async fn run(&self, command: Command) -> Result<Value, ApiError> {
        // Never queue passwords or let overlapping sign-ins replace a session.
        let mut slot = self.active.try_lock().map_err(|_| {
            ApiError::new(
                "account_busy",
                "A web account request is already in progress.",
            )
        })?;
        let (input, action) = match command {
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
            Command::Status(_) => {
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
        if slot.is_some() {
            return Err(ApiError::new(
                "already_signed_in",
                "Sign out before switching accounts.",
            ));
        }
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
