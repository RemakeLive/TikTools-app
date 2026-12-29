use super::*;
use tiktools_control_api::{ControlApi, ControlRouter};
use tokio::{
    io::{AsyncBufReadExt, AsyncReadExt, AsyncWriteExt, BufReader},
    net::TcpListener,
    task::JoinHandle,
};

const EMAIL: &str = "creator@example.invalid";
const PASSWORD: &str = "fixture only";
const CODE: &str = "0123456789abcdef0123456789abcdef";
const EXCHANGE: &str = "POST /v1/google/desktop/exchange";
const NEXT_PASSWORD: &str = "new 🔑123";
const PROVIDERS: &str = "GET /v1/auth/providers";
const PLAN: &str = "GET /v1/plan";
const REQUEST: &str = "POST /v1/password/reset/request";
const CONFIRM: &str = "POST /v1/password/reset/confirm";
const CHANGE: &str = "POST /v1/account/password";
const TOKEN: &str = "synthetic-session-handle";

fn request(action: &str) -> Value {
    let params = match action {
        "login" | "register" => json!({ "email": EMAIL, "password": PASSWORD }),
        "passwordRequest" => json!({"email":EMAIL}),
        "passwordReset" => json!({"email":EMAIL,"code":CODE,"newPassword":NEXT_PASSWORD}),
        "passwordChange" => json!({"currentPassword":PASSWORD,"newPassword":NEXT_PASSWORD}),
        "googleBegin" => json!({"locale":"es"}),
        "googleComplete" => json!({"code":CODE}),
        _ => json!({}),
    };
    json!({
        "jsonrpc": "2.0", "id": "rpc-1",
        "method": format!("ui.webAccount.{action}"), "params": params,
    })
}

#[test]
fn web_account_commands_are_absent_from_the_shared_control_plane() {
    let mut router = ControlRouter::new();
    ControlApi::register_all(&mut router);
    for action in [
        "login",
        "register",
        "passwordOptions",
        "passwordRequest",
        "passwordReset",
        "passwordChange",
        "googleBegin",
        "googleComplete",
        "googleCancel",
        "status",
        "documents",
        "logout",
    ] {
        let call = request(action);
        assert!(handles(&call));
        assert!(router.get(call["method"].as_str().unwrap()).is_none());
    }
    assert!(!handles(&json!({"method":"cloud.login.begin"})));
}

/// A loopback peer checks the complete credential payload and bearer boundary.
async fn fixture(steps: Vec<(&'static str, u16)>) -> (WebAccount, JoinHandle<()>) {
    tiktools_tls::ensure_default_crypto_provider();
    let server = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let origin = format!("http://{}", server.local_addr().unwrap());
    let account = WebAccount {
        backend: Some(Backend::authenticated(&origin).unwrap()),
        launch: |url| {
            let challenge = url
                .strip_prefix(
                    "https://remakelive.stream/studio/app/login.html?locale=es#desktop-google=",
                )
                .unwrap();
            assert_eq!(challenge.len(), 64);
            assert!(challenge
                .bytes()
                .all(|b| b.is_ascii_digit() || matches!(b, b'a'..=b'f')));
            Ok(())
        },
        ..WebAccount::default()
    };
    let task = tokio::spawn(async move {
        let mut verifier = None;
        for (route, status) in steps {
            let mut socket = BufReader::new(server.accept().await.unwrap().0);
            let mut line = String::new();
            socket.read_line(&mut line).await.unwrap();
            assert_eq!(line, format!("{route} HTTP/1.1\r\n"));
            let mut length = 0;
            let mut authorized = false;
            loop {
                line.clear();
                assert!(socket.read_line(&mut line).await.unwrap() > 0);
                if line == "\r\n" {
                    break;
                }
                let (name, value) = line.trim().split_once(':').unwrap();
                if name.eq_ignore_ascii_case("authorization") {
                    assert!(value.trim() == format!("Bearer {TOKEN}"));
                    authorized = true;
                }
                if name.eq_ignore_ascii_case("content-length") {
                    length = value.trim().parse().unwrap();
                }
                assert!(!name.eq_ignore_ascii_case("origin"));
            }
            let posting = route.starts_with("POST ");
            assert_eq!(
                authorized,
                if posting {
                    route == CHANGE
                } else {
                    route != PROVIDERS
                }
            );
            if posting {
                let mut body = vec![0; length];
                socket.read_exact(&mut body).await.unwrap();
                let input = serde_json::from_slice::<Value>(&body).unwrap();
                if route == EXCHANGE {
                    let secret = input["verifier"].as_str().unwrap();
                    assert_eq!(secret.len(), 64);
                    assert!(secret
                        .bytes()
                        .all(|b| b.is_ascii_digit() || matches!(b, b'a'..=b'f')));
                    assert!(input == json!({"code":CODE, "verifier":secret}));
                    assert!(verifier.get_or_insert_with(|| secret.to_owned()) == secret);
                } else if route == REQUEST {
                    assert!(input == json!({"email":EMAIL}));
                } else if route == CONFIRM {
                    assert!(
                        input == json!({"email":EMAIL,"code":CODE,"new_password":NEXT_PASSWORD})
                    );
                } else if route == CHANGE {
                    assert!(
                        input == json!({"current_password":PASSWORD,"new_password":NEXT_PASSWORD})
                    );
                } else {
                    assert!(input == request("login")["params"]);
                }
            }
            let body = match status {
                202 | 204 => String::new(),
                200 if route == PROVIDERS => {
                    json!({"google":true,"password_reset":true}).to_string()
                }
                200 if route == PLAN => {
                    json!({"owner":"u-fixture","has_password":true,"email":EMAIL}).to_string()
                }
                200 if route == "GET /v1/documents" => json!([{
                    "id": "automations",
                    "revision": 2,
                    "document": { "schema": "automation/v1", "workspace": {"content": PASSWORD} },
                }])
                .to_string(),
                200 => {
                    let mut session = json!({"owner":"u-fixture", "expires_at":2_000_000_000});
                    if posting {
                        session["token"] = json!(TOKEN);
                    }
                    if route == EXCHANGE {
                        session["email"] = json!(EMAIL);
                    }
                    session.to_string()
                }
                _ => format!("{EMAIL} {PASSWORD} {TOKEN} {CODE} {NEXT_PASSWORD}"),
            };
            let response = format!(
                "HTTP/1.1 {status} fixture\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
                body.len()
            );
            socket
                .get_mut()
                .write_all(response.as_bytes())
                .await
                .unwrap();
        }
    });
    (account, task)
}

async fn call(account: &WebAccount, action: &str) -> Result<Value, String> {
    let response = account.execute(request(action)).await;
    assert!(response.id == RpcId::String("rpc-1".into()));
    let encoded = serde_json::to_string(&response).unwrap();
    assert!(!encoded.contains(TOKEN) && !encoded.contains(PASSWORD) && !encoded.contains(CODE));
    assert!(!encoded.contains(NEXT_PASSWORD));
    if let Some(error) = response.error {
        assert!(!encoded.contains(EMAIL));
        return Err(error.code);
    }
    Ok(response.result.unwrap())
}

#[tokio::test]
async fn owner_gets_only_document_metadata_and_stops_seeing_it_after_revocation() {
    let (account, server) = fixture(vec![
        ("POST /v1/session", 200),
        ("GET /v1/documents", 200),
        ("GET /v1/documents", 401),
    ])
    .await;
    assert_eq!(call(&account, "documents").await.unwrap(), signed_out());
    call(&account, "login").await.unwrap();
    assert_eq!(
        call(&account, "documents").await.unwrap(),
        json!({"signedIn":true,"documents":[{"id":"automations","revision":2}]}),
    );
    assert_eq!(call(&account, "documents").await.unwrap(), signed_out());
    assert_eq!(call(&account, "status").await.unwrap(), signed_out());
    server.await.unwrap();
}

#[tokio::test]
async fn session_is_host_local_verified_and_removed_after_logout_or_expiration() {
    let (account, server) = fixture(vec![
        ("POST /v1/register", 200),
        ("GET /v1/session", 200),
        ("DELETE /v1/session", 204),
        ("POST /v1/session", 200),
        ("GET /v1/session", 401),
    ])
    .await;
    let signed =
        json!({"signedIn":true,"email":EMAIL,"owner":"u-fixture","expiresAt":2_000_000_000});
    assert_eq!(call(&account, "status").await.unwrap(), signed_out());
    assert_eq!(call(&account, "register").await.unwrap(), signed);
    assert_eq!(
        call(&WebAccount::default(), "status").await.unwrap(),
        signed_out()
    );
    assert_eq!(
        call(&account, "login").await.unwrap_err(),
        "already_signed_in"
    );
    assert_eq!(call(&account, "status").await.unwrap(), signed);
    assert_eq!(call(&account, "logout").await.unwrap(), signed_out());
    assert_eq!(call(&account, "login").await.unwrap(), signed);
    assert_eq!(call(&account, "status").await.unwrap(), signed_out());
    assert_eq!(call(&account, "status").await.unwrap(), signed_out());
    server.await.unwrap();
}

#[tokio::test]
async fn errors_are_redacted_and_logout_always_drops_the_local_handle() {
    let (account, server) = fixture(vec![
        ("POST /v1/register", 404),
        ("POST /v1/register", 400),
        ("POST /v1/session", 401),
        ("POST /v1/session", 429),
        ("POST /v1/session", 200),
        ("GET /v1/session", 503),
        ("DELETE /v1/session", 503),
    ])
    .await;
    assert_eq!(
        call(&account, "register").await.unwrap_err(),
        "registration_disabled"
    );
    assert_eq!(
        call(&account, "register").await.unwrap_err(),
        "invalid_registration"
    );
    assert_eq!(
        call(&account, "login").await.unwrap_err(),
        "invalid_credentials"
    );
    assert_eq!(call(&account, "login").await.unwrap_err(), "rate_limited");
    call(&account, "login").await.unwrap();
    assert_eq!(
        call(&account, "status").await.unwrap_err(),
        "account_unavailable"
    );
    assert_eq!(
        call(&account, "logout").await.unwrap_err(),
        "logout_unconfirmed"
    );
    assert_eq!(call(&account, "status").await.unwrap(), signed_out());
    server.await.unwrap();
}

#[tokio::test]
async fn the_page_cannot_supply_an_origin_or_queue_a_second_request() {
    let account = WebAccount {
        backend: None,
        ..WebAccount::default()
    };
    let mut forged = request("register");
    forged["params"]["origin"] = json!("https://example.invalid");
    let response = account.execute(forged).await;
    assert_eq!(response.error.unwrap().code, "invalid_params");
    let _busy = account.state.lock().await;
    assert_eq!(call(&account, "login").await.unwrap_err(), "account_busy");
}

#[tokio::test]
async fn google_handoff_retries_with_the_same_verifier_and_keeps_the_session_native() {
    let (account, server) = fixture(vec![
        (EXCHANGE, 401),
        (EXCHANGE, 429),
        (EXCHANGE, 200),
        ("GET /v1/session", 200),
        ("DELETE /v1/session", 204),
    ])
    .await;
    assert_eq!(
        call(&account, "googleBegin").await.unwrap(),
        json!({"started":true})
    );
    assert_eq!(
        call(&account, "googleComplete").await.unwrap_err(),
        "invalid_desktop_code"
    );
    assert_eq!(
        call(&account, "googleComplete").await.unwrap_err(),
        "rate_limited"
    );
    let signed =
        json!({"signedIn":true,"email":EMAIL,"owner":"u-fixture","expiresAt":2_000_000_000});
    assert_eq!(call(&account, "googleComplete").await.unwrap(), signed);
    assert!(account.state.lock().await.pending.is_none());
    assert_eq!(
        call(&account, "googleBegin").await.unwrap_err(),
        "already_signed_in"
    );
    assert_eq!(call(&account, "googleCancel").await.unwrap(), signed);
    assert_eq!(call(&account, "logout").await.unwrap(), signed_out());
    assert_eq!(
        call(&account, "googleComplete").await.unwrap_err(),
        "invalid_desktop_code"
    );
    server.await.unwrap();
}

#[tokio::test]
async fn google_handoff_rejects_forged_urls_malformed_codes_and_expired_or_cancelled_attempts() {
    let (mut account, server) = fixture(vec![]).await;
    for params in [
        json!({"locale":"en#extra"}),
        json!({"locale":"es", "url":"https://example.invalid"}),
    ] {
        let mut forged = request("googleBegin");
        forged["params"] = params;
        assert_eq!(
            account.execute(forged).await.error.unwrap().code,
            "invalid_params"
        );
    }
    call(&account, "googleBegin").await.unwrap();
    let mut bad = request("googleComplete");
    bad["params"]["code"] = json!(CODE.to_uppercase());
    assert_eq!(
        account.execute(bad).await.error.unwrap().code,
        "invalid_desktop_code"
    );
    account.state.lock().await.pending.as_mut().unwrap().expires = Instant::now();
    assert_eq!(
        call(&account, "googleComplete").await.unwrap_err(),
        "invalid_desktop_code"
    );
    assert!(account.state.lock().await.pending.is_none());
    call(&account, "googleBegin").await.unwrap();
    assert_eq!(call(&account, "googleCancel").await.unwrap(), signed_out());
    assert_eq!(
        call(&account, "googleComplete").await.unwrap_err(),
        "invalid_desktop_code"
    );

    account.launch = |_| Err(std::io::ErrorKind::NotFound.into());
    assert_eq!(
        call(&account, "googleBegin").await.unwrap_err(),
        "account_unavailable"
    );
    assert!(account.state.lock().await.pending.is_none());
    server.await.unwrap();
}

#[tokio::test]
async fn password_recovery_is_anonymous_and_never_establishes_a_session() {
    let (account, server) = fixture(vec![
        (PROVIDERS, 200),
        (REQUEST, 404),
        (REQUEST, 429),
        (REQUEST, 202),
        (CONFIRM, 400),
        (CONFIRM, 204),
    ])
    .await;
    assert_eq!(
        call(&account, "passwordOptions").await.unwrap(),
        json!({"reset":true})
    );
    call(&account, "googleBegin").await.unwrap();
    assert_eq!(
        call(&account, "passwordRequest").await.unwrap_err(),
        "reset_unavailable"
    );
    assert!(account.state.lock().await.pending.is_none());
    assert_eq!(
        call(&account, "passwordRequest").await.unwrap_err(),
        "rate_limited"
    );
    assert_eq!(
        call(&account, "passwordRequest").await.unwrap(),
        json!({"ok":true})
    );
    assert_eq!(
        call(&account, "passwordReset").await.unwrap_err(),
        "invalid_reset_code"
    );
    assert_eq!(
        call(&account, "passwordReset").await.unwrap(),
        json!({"ok":true})
    );
    assert_eq!(call(&account, "status").await.unwrap(), signed_out());
    server.await.unwrap();
}

#[tokio::test]
async fn password_change_preserves_the_session_on_rejection_and_drops_it_on_success_or_expiry() {
    let (account, server) = fixture(vec![
        ("POST /v1/session", 200),
        (PLAN, 200),
        (PROVIDERS, 200),
        (CHANGE, 403),
        (CHANGE, 409),
        (CHANGE, 422),
        (CHANGE, 204),
        ("POST /v1/session", 200),
        (CHANGE, 401),
        ("POST /v1/session", 200),
        (PLAN, 401),
    ])
    .await;
    assert_eq!(
        call(&account, "passwordChange").await.unwrap_err(),
        "signed_out"
    );
    call(&account, "login").await.unwrap();
    assert_eq!(
        call(&account, "passwordOptions").await.unwrap(),
        json!({"reset":true,"hasPassword":true})
    );
    assert_eq!(
        call(&account, "passwordRequest").await.unwrap_err(),
        "already_signed_in"
    );
    assert_eq!(
        call(&account, "passwordReset").await.unwrap_err(),
        "already_signed_in"
    );
    let mut same = request("passwordChange");
    same["params"]["newPassword"] = json!(PASSWORD);
    assert_eq!(
        account.execute(same).await.error.unwrap().code,
        "password_policy"
    );
    for code in ["invalid_credentials", "account_conflict", "password_policy"] {
        assert_eq!(call(&account, "passwordChange").await.unwrap_err(), code);
    }
    assert_eq!(
        call(&account, "passwordChange").await.unwrap(),
        json!({"ok":true})
    );
    assert_eq!(call(&account, "status").await.unwrap(), signed_out());
    for action in ["passwordChange", "passwordOptions"] {
        call(&account, "login").await.unwrap();
        assert_eq!(call(&account, action).await.unwrap_err(), "signed_out");
        assert_eq!(call(&account, "status").await.unwrap(), signed_out());
    }
    server.await.unwrap();
}

#[tokio::test]
async fn invalid_password_inputs_are_rejected_before_network_and_writes_require_exact_status() {
    let (account, server) = fixture(vec![(REQUEST, 200), (CONFIRM, 503)]).await;
    for (key, value, code) in [
        ("origin", "https://example.invalid".into(), "invalid_params"),
        ("newPassword", "🔑".repeat(129), "password_policy"),
        ("newPassword", "🔑".repeat(7), "password_policy"),
        ("code", CODE.to_uppercase(), "invalid_reset_code"),
    ] {
        let mut bad = request("passwordReset");
        bad["params"][key] = json!(value);
        assert_eq!(account.execute(bad).await.error.unwrap().code, code);
    }
    for action in ["passwordRequest", "passwordReset"] {
        assert_eq!(
            call(&account, action).await.unwrap_err(),
            "account_unavailable"
        );
    }
    server.await.unwrap();
}
