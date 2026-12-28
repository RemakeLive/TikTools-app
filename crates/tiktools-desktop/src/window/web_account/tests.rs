use super::*;
use tiktools_control_api::{ControlApi, ControlRouter};
use tokio::{
    io::{AsyncBufReadExt, AsyncReadExt, AsyncWriteExt, BufReader},
    net::TcpListener,
    task::JoinHandle,
};

const EMAIL: &str = "creator@example.invalid";
const PASSWORD: &str = "fixture only";
const TOKEN: &str = "synthetic-session-handle";

fn request(action: &str) -> Value {
    let params = match action {
        "login" | "register" => json!({ "email": EMAIL, "password": PASSWORD }),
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
    for action in ["login", "register", "status", "documents", "logout"] {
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
        active: Mutex::new(None),
    };
    let task = tokio::spawn(async move {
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
            let signing_in = route.starts_with("POST ");
            assert_eq!(authorized, !signing_in);
            if signing_in {
                let mut body = vec![0; length];
                socket.read_exact(&mut body).await.unwrap();
                assert!(
                    serde_json::from_slice::<Value>(&body).unwrap() == request("login")["params"]
                );
            }
            let body = match status {
                204 => String::new(),
                200 if route == "GET /v1/documents" => json!([{
                    "id": "automations",
                    "revision": 2,
                    "document": { "schema": "automation/v1", "workspace": {"content": PASSWORD} },
                }])
                .to_string(),
                200 => {
                    let mut session = json!({"owner":"u-fixture", "expires_at":2_000_000_000});
                    if signing_in {
                        session["token"] = json!(TOKEN);
                    }
                    session.to_string()
                }
                _ => format!("{EMAIL} {PASSWORD} {TOKEN}"),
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
    assert!(!encoded.contains(TOKEN) && !encoded.contains(PASSWORD));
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
        active: Mutex::new(None),
    };
    let mut forged = request("register");
    forged["params"]["origin"] = json!("https://example.invalid");
    let response = account.execute(forged).await;
    assert_eq!(response.error.unwrap().code, "invalid_params");
    let _busy = account.active.lock().await;
    assert_eq!(call(&account, "login").await.unwrap_err(), "account_busy");
}
