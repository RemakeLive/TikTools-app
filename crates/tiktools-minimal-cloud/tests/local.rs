//! Run with the pinned server via tests/local.sh.
use reqwest::StatusCode;
use ring::{
    digest,
    rand::{SecureRandom, SystemRandom},
    signature::{Ed25519KeyPair, KeyPair},
};
use serde_json::{json, Value};
use std::{
    io::{BufRead, BufReader},
    num::NonZeroU16,
    path::Path,
    process::{Child, Command, Stdio},
};
use tiktools_minimal_cloud::{Backend, Backup, Client, Credentials, Document, Error, Write};

fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

fn secret() -> String {
    let mut bytes = [0; 32];
    SystemRandom::new().fill(&mut bytes).unwrap();
    hex(&bytes)
}

fn account(owner: &str, token: &str, key: &str) -> Value {
    json!({"owner":owner,"token_sha256":hex(digest::digest(&digest::SHA256,token.as_bytes()).as_ref()),"recovery_key":key})
}

struct Server(Child);
impl Drop for Server {
    fn drop(&mut self) {
        let _ = self.0.kill();
        self.0.wait().unwrap();
    }
}

fn command(op: &str, root: &Path) -> Command {
    process("MINIMAL_CLOUD_BIN", op, root)
}

fn process(binary: &str, op: &str, root: &Path) -> Command {
    let mut cmd = Command::new(std::env::var_os(binary).unwrap());
    cmd.arg(op)
        .arg(root)
        .env_clear()
        .stdin(Stdio::piped())
        .stdout(Stdio::piped());
    cmd
}

fn start(root: &Path, config: &Value) -> (Server, NonZeroU16) {
    if !root.exists() {
        assert!(command("init", root).status().unwrap().success());
    }
    serve("MINIMAL_CLOUD_BIN", root, config)
}

fn serve(binary: &str, root: &Path, config: &Value) -> (Server, NonZeroU16) {
    let mut server = Server(process(binary, "serve", root).spawn().unwrap());
    serde_json::to_writer(server.0.stdin.take().unwrap(), config).unwrap();
    let line = BufReader::new(server.0.stdout.take().unwrap())
        .lines()
        .next()
        .unwrap()
        .unwrap();
    let port = line.strip_prefix("127.0.0.1:").unwrap().parse().unwrap();
    (server, port)
}

fn publish(root: &Path, config: &mut Value) {
    let rng = SystemRandom::new();
    let key =
        Ed25519KeyPair::from_pkcs8(Ed25519KeyPair::generate_pkcs8(&rng).unwrap().as_ref()).unwrap();
    config["publishers"] = json!({"fixture":hex(key.public_key().as_ref())});
    let release = format!(
        r#"{{"publisher":"fixture","plugin":"clock","version":[1,2,3],"commit":"{}","sha256":"{}"}}"#,
        "a".repeat(40),
        "b".repeat(64)
    );
    let signature = key.sign(format!("minimal-cloud/release/v1\0{release}").as_bytes());
    let policy = json!({"publishers":config["publishers"],"reviews":[{
        "release":serde_json::from_str::<Value>(&release).unwrap(),"approved":true,"signature":hex(signature.as_ref())
    }]});
    let mut child = command("review", root).spawn().unwrap();
    serde_json::to_writer(child.stdin.take().unwrap(), &policy).unwrap();
    let output = child.wait_with_output().unwrap();
    assert!(output.status.success());
    config["catalog_sha256"] = json!(String::from_utf8(output.stdout).unwrap().trim());
}

fn rejected<T>(result: Result<T, Error>, code: StatusCode) {
    assert_eq!(result.err(), Some(Error::Http(code)));
}

#[tokio::test]
#[ignore = "requires a disposable pinned minimal-cloud binary"]
async fn local_roundtrip() {
    tiktools_tls::ensure_default_crypto_provider();
    let tmp = tempfile::tempdir().unwrap();
    let root = tmp.path().join("source");
    let (alice, bob, key) = (secret(), secret(), secret());
    let mut config =
        json!({"accounts":[account("alice",&alice,&key),account("bob",&bob,&secret())]});
    let (server, port) = start(&root, &config);
    let client = Client::local(port, &alice).unwrap();
    assert!(client.list().await.unwrap().is_empty());
    assert!(client.catalog().await.unwrap().is_empty());
    rejected(client.export().await, StatusCode::NOT_FOUND);
    rejected(
        Client::local(port, &secret()).unwrap().list().await,
        StatusCode::UNAUTHORIZED,
    );

    let mut demo = Command::new(std::env::var_os("PREFERENCES_BIN").unwrap())
        .env_clear()
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .spawn()
        .unwrap();
    serde_json::to_writer(
        demo.stdin.take().unwrap(),
        &json!({"port":port,"token":alice,"expected_revision":0,
        "preferences":{"theme":"dark","reducedMotion":true,"locale":"en","localOnly":"private"}}),
    )
    .unwrap();
    let output = demo.wait_with_output().unwrap();
    assert!(output.status.success());
    assert_eq!(output.stdout, b"1\n");
    let desktop = client.get("desktop").await.unwrap();
    assert_eq!(
        serde_json::to_value(&desktop.document).unwrap(),
        json!({"schema":"preferences/v1","theme":"dark","reduced_motion":true})
    );

    let mut write = Write {
        expected_revision: desktop.revision,
        document: desktop.document,
    };
    let updated = client.put("desktop", &write).await.unwrap();
    rejected(client.put("desktop", &write).await, StatusCode::CONFLICT);
    rejected(client.delete("desktop", 1).await, StatusCode::CONFLICT);
    let other = Client::local(port, &bob).unwrap();
    assert!(other.list().await.unwrap().is_empty());
    rejected(other.get("desktop").await, StatusCode::NOT_FOUND);
    rejected(
        other.delete("desktop", updated.revision).await,
        StatusCode::NOT_FOUND,
    );
    let keep = Write {
        expected_revision: 0,
        document: Document::Note {
            text: "Rehearsal".into(),
        },
    };
    let retained = client.put("ideas", &keep).await.unwrap();
    client.delete("desktop", updated.revision).await.unwrap();
    drop(server);
    assert_eq!(client.list().await.err(), Some(Error::Transport));

    let rotated = secret();
    config["accounts"][0] = account("alice", &rotated, &key);
    publish(&root, &mut config);
    let (_second, port) = start(&root, &config);
    rejected(
        Client::local(port, &alice).unwrap().list().await,
        StatusCode::UNAUTHORIZED,
    );
    let client = Client::local(port, &rotated).unwrap();
    assert!(client.get("ideas").await.unwrap() == retained);
    let catalog = client.catalog().await.unwrap();
    assert_eq!(catalog.len(), 1);
    assert_eq!(catalog[0].review.release.plugin, "clock");
    rejected(client.get("desktop").await, StatusCode::NOT_FOUND);
    write.expected_revision = 0;
    let new = client.put("desktop", &write).await.unwrap();
    assert!(new.revision > updated.revision);
    rejected(
        client.delete("desktop", updated.revision).await,
        StatusCode::CONFLICT,
    );

    write.document = Document::Note { text: " ".into() };
    rejected(
        client.put("invalid", &write).await,
        StatusCode::UNPROCESSABLE_ENTITY,
    );
    for (id, doc) in [
        (
            "counter",
            json!({"schema":"variable/v1","name":"counter","value":42}),
        ),
        (
            "clock",
            json!({"schema":"plugin-selection/v1","plugin_id":"acme.clock","version":"1.2.3","enabled":true}),
        ),
        (
            "check",
            json!({"schema":"task/v1","title":"Check microphone","done":false}),
        ),
    ] {
        write.document = serde_json::from_value(doc).unwrap();
        client.put(id, &write).await.unwrap();
    }
    write.expected_revision = new.revision;
    rejected(client.put("desktop", &write).await, StatusCode::CONFLICT);
    let records = client.list().await.unwrap();
    assert_eq!(records.len(), 5);
    let backup = client.export().await.unwrap();
    assert_eq!(backup.snapshot.owner, "alice");
    assert!(backup.snapshot.records == records);
    rejected(
        Client::local(port, &bob).unwrap().import(&backup).await,
        StatusCode::UNPROCESSABLE_ENTITY,
    );
    rejected(client.import(&backup).await, StatusCode::CONFLICT);
    let bytes = serde_json::to_vec(&backup).unwrap();
    let restored: Backup = serde_json::from_slice(&bytes).unwrap();
    config = json!({"accounts":[account("alice",&alice,&key)]});
    let destination = tmp.path().join("destination");
    let (server, port) = start(&destination, &config);
    let target = Client::local(port, &alice).unwrap();
    let mut altered = backup;
    altered.snapshot.records[0].revision += 1;
    rejected(
        target.import(&altered).await,
        StatusCode::UNPROCESSABLE_ENTITY,
    );
    target.import(&restored).await.unwrap();
    drop(server);
    let (_restart, port) = start(&destination, &config);
    assert!(Client::local(port, &alice).unwrap().list().await.unwrap() == records);
}

fn cli(target: &Value, operation: Value, expected: i32) -> Value {
    let mut child = Command::new(std::env::var_os("CLOUD_CLI_BIN").unwrap())
        .env_clear()
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .unwrap();
    serde_json::to_writer(
        child.stdin.take().unwrap(),
        &json!({"backend":target,"operation":operation}),
    )
    .unwrap();
    let out = child.wait_with_output().unwrap();
    if let Some(token) = target
        .get("token")
        .or_else(|| target.pointer("/credentials/password"))
        .and_then(Value::as_str)
    {
        for stream in [&out.stdout, &out.stderr] {
            assert!(!String::from_utf8_lossy(stream).contains(token));
        }
    }
    assert_eq!(out.status.code(), Some(expected));
    if expected == 0 {
        assert!(out.stderr.is_empty());
        serde_json::from_slice(&out.stdout).unwrap()
    } else {
        assert!(out.stdout.is_empty());
        Value::String(String::from_utf8(out.stderr).unwrap())
    }
}

#[test]
#[ignore = "requires a disposable pinned minimal-cloud binary"]
fn cli_restores_selected_overlay_checkpoint() {
    let tmp = tempfile::tempdir().unwrap();
    let (alice, bob) = (secret(), secret());
    let config = json!({"accounts":[
        account("alice", &alice, &secret()),
        account("bob", &bob, &secret()),
    ]});
    let (_server, port) = start(&tmp.path().join("overlays"), &config);
    let target = json!({"mode":"automation","port":port,"token":alice});
    let other = json!({"mode":"automation","port":port,"token":bob});
    let get = json!({"op":"get","id":"show"});
    let mut put = json!({"op":"put","id":"show","write":{
        "expected_revision":0,
        "document":{"schema":"overlay/v1","local_id":"Show_1","stage":{
            "version":1,"width":960,"height":540,
            "scenes":[{"id":"opening","layers":[{"id":"title","component":"headline","text":"Original"}]}]
        }}
    }});
    let original = cli(&target, put.clone(), 0);
    let other_record = cli(&other, put.clone(), 0);
    let backup = cli(&target, json!({"op":"export"}), 0);
    assert_eq!(backup["snapshot"]["records"], json!([original]));
    put["write"]["expected_revision"] = original["revision"].clone();
    put["write"]["document"]["stage"]["scenes"][0]["layers"][0]["text"] = json!("Changed");
    let changed = cli(&target, put, 0);
    let mut operation = json!({"op":"restore","id":"show","restore":{
        "backup":backup,
        "source_revision":original["revision"],
        "expected_revision":changed["revision"]
    }});
    cli(&target, operation.clone(), 2);
    operation["confirm"] = json!(false);
    cli(&target, operation.clone(), 2);
    assert_eq!(cli(&target, get.clone(), 0), changed);

    operation["confirm"] = json!(true);
    let mut foreign_restore = operation.clone();
    foreign_restore["restore"]["expected_revision"] = other_record["revision"].clone();
    let error = cli(&other, foreign_restore, 3);
    assert!(error.as_str().unwrap().contains("422"));
    assert_eq!(cli(&other, get.clone(), 0), other_record);

    let restored = cli(&target, operation.clone(), 0);
    assert_eq!(restored["id"], original["id"]);
    assert_eq!(restored["document"], original["document"]);
    assert_eq!(
        restored["revision"].as_u64(),
        Some(changed["revision"].as_u64().unwrap() + 1)
    );
    assert_eq!(cli(&target, get, 0), restored);
    let error = cli(&target, operation, 3);
    assert!(error.as_str().unwrap().contains("409"));
}

fn exercise_cli(target: &Value) {
    assert_eq!(cli(target, json!({"op":"list"}), 0), json!([]));
    assert_eq!(cli(target, json!({"op":"catalog"}), 0), json!([]));
    let mut put = json!({"op":"put","id":"ideas","write":{"expected_revision":0,"document":{"schema":"note/v1","text":"fixture"}}});
    let created = cli(target, put.clone(), 0);
    assert_eq!(cli(target, json!({"op":"get","id":"ideas"}), 0), created);
    assert!(cli(target, put.clone(), 3)
        .as_str()
        .unwrap()
        .contains("409"));
    put["write"]["expected_revision"] = created["revision"].clone();
    put["write"]["document"]["text"] = json!("updated");
    let updated = cli(target, put, 0);
    let backup = cli(target, json!({"op":"export"}), 0);
    assert_eq!(backup["schema"], "backup/v2");
    assert_eq!(backup["snapshot"]["records"][0], updated);
    assert!(cli(target, json!({"op":"import","backup":backup}), 3)
        .as_str()
        .unwrap()
        .contains("409"));
    cli(
        target,
        json!({"op":"delete","id":"ideas","expected_revision":updated["revision"]}),
        0,
    );
    assert_eq!(cli(target, json!({"op":"list"}), 0), json!([]));
}

#[test]
#[ignore = "requires a disposable pinned minimal-cloud binary"]
fn cli_roundtrip() {
    let tmp = tempfile::tempdir().unwrap();
    let token = secret();
    let config = json!({"accounts":[account("alice",&token,&secret())]});
    let (_server, port) = start(&tmp.path().join("authenticated"), &config);
    let origin = format!("http://127.0.0.1:{port}");
    let target = json!({"mode":"automation","port":port,"token":token});
    exercise_cli(&target);
    let credentials =
        json!({"origin":"https://example.test","email":"test@example.invalid","password":secret()});
    cli(
        &json!({"mode":"custom","origin":origin,"credentials":credentials}),
        json!({"op":"list"}),
        2,
    );
    cli(
        &json!({"mode":"local","origin":origin,"credentials":credentials}),
        json!({"op":"list"}),
        2,
    );
    let no_login = json!({"mode":"local","origin":origin});
    assert!(cli(&no_login, json!({"op":"list"}), 3)
        .as_str()
        .unwrap()
        .contains("401"));
}

fn provision(cmd: &mut Command, input: &Value) {
    let mut child = cmd.spawn().unwrap();
    serde_json::to_writer(child.stdin.take().unwrap(), input).unwrap();
    assert!(child.wait_with_output().unwrap().status.success());
}

#[test]
#[ignore = "requires the local profile of the pinned server"]
fn single_owner_cli() {
    let tmp = tempfile::tempdir().unwrap();
    let config = json!({"mode":"local","recovery_key":secret()});
    let mut snapshot = Value::Null;
    for directory in ["source", "restore"] {
        let root = tmp.path().join(directory);
        provision(command("init", &root).arg("local"), &config);
        let (_server, port) = start(&root, &config);
        let target = json!({"mode":"local","origin":format!("http://127.0.0.1:{port}")});
        if directory == "source" {
            let login = json!({"origin":target["origin"],"email":"test@example.invalid","password":secret()});
            cli(
                &json!({"mode":"custom","origin":target["origin"],"credentials":login}),
                json!({"op":"list"}),
                3,
            );
            cli(
                &json!({"mode":"automation","port":port,"token":secret()}),
                json!({"op":"list"}),
                3,
            );
            exercise_cli(&target);
            cli(
                &target,
                json!({"op":"put","id":"task","write":{"expected_revision":0,"document":{"schema":"task/v1","title":"Check","done":false}}}),
                0,
            );
            snapshot = cli(&target, json!({"op":"export"}), 0);
            assert_eq!(snapshot["snapshot"]["owner"], "local");
        } else {
            cli(&target, json!({"op":"import","backup":snapshot}), 0);
            assert_eq!(
                cli(&target, json!({"op":"list"}), 0),
                snapshot["snapshot"]["records"]
            );
        }
    }
}

#[tokio::test]
#[ignore = "requires the hosted Better Auth profile of the pinned server"]
async fn hosted_sessions() {
    const HOSTED: &str = "HOSTED_CLOUD_BIN";
    tiktools_tls::ensure_default_crypto_provider();
    let tmp = tempfile::tempdir().unwrap();
    let root = tmp.path().join("hosted");
    let config = json!({"mode":"hosted","secret":secret(),"recovery_key":secret()});
    provision(process(HOSTED, "init", &root).arg("hosted"), &config);
    let alice = json!({"email":"alice@example.invalid","password":secret()});
    let bob = json!({"email":"bob@example.invalid","password":secret()});
    for credentials in [&alice, &bob] {
        provision(
            &mut process(HOSTED, "user-add", &root),
            &json!({"config":config,"credentials":credentials}),
        );
    }
    let (server, port) = serve(HOSTED, &root, &config);
    let origin = format!("http://127.0.0.1:{port}");
    let anonymous = json!({"mode":"local","origin":origin});
    assert!(cli(&anonymous, json!({"op":"list"}), 3)
        .as_str()
        .unwrap()
        .contains("401"));
    let backend = Backend::authenticated(&origin).unwrap();
    let login = |user: &Value| Credentials {
        origin: origin.clone(),
        email: user["email"].as_str().unwrap().into(),
        password: user["password"].as_str().unwrap().into(),
    };
    let a = Client::connect(backend.clone(), Some(login(&alice)))
        .await
        .unwrap();
    let b = Client::connect(backend.clone(), Some(login(&bob)))
        .await
        .unwrap();
    let owner = a.session().await.unwrap().owner;
    assert_ne!(owner, b.session().await.unwrap().owner);
    assert!(a.catalog().await.unwrap().is_empty());
    let mut write = Write {
        expected_revision: 0,
        document: Document::Note {
            text: "first".into(),
        },
    };
    let created = a.put("note", &write).await.unwrap();
    rejected(a.put("note", &write).await, StatusCode::CONFLICT);
    write.expected_revision = created.revision;
    write.document = Document::Note {
        text: "edited".into(),
    };
    let edited = a.put("note", &write).await.unwrap();
    rejected(b.get("note").await, StatusCode::NOT_FOUND);
    assert!(b.list().await.unwrap().is_empty());
    let backup = a.export().await.unwrap();
    assert_eq!(backup.snapshot.owner, owner);
    rejected(b.import(&backup).await, StatusCode::UNPROCESSABLE_ENTITY);
    rejected(a.import(&backup).await, StatusCode::CONFLICT);
    a.logout().await.unwrap();
    b.logout().await.unwrap();
    let mut invalid = login(&alice);
    invalid.password = secret();
    rejected(
        Client::connect(backend, Some(invalid)).await,
        StatusCode::UNAUTHORIZED,
    );
    drop(server);
    let (_restart, port) = serve(HOSTED, &root, &config);
    let origin = format!("http://127.0.0.1:{port}");
    let mut credentials = alice;
    credentials["origin"] = json!(origin);
    let target = json!({"mode":"custom","origin":origin,"credentials":credentials});
    let session = cli(&target, json!({"op":"session"}), 0);
    assert_eq!(session["owner"], owner);
    assert_eq!(session.as_object().unwrap().len(), 2);
    let a = Client::connect(
        Backend::authenticated(&origin).unwrap(),
        Some(serde_json::from_value(credentials).unwrap()),
    )
    .await
    .unwrap();
    assert!(a.get("note").await.unwrap() == edited);
    a.delete("note", edited.revision).await.unwrap();
    a.logout().await.unwrap();
}

#[test]
#[ignore = "requires the built CLI"]
fn cli_protects_reflected_secrets_and_uncertain_writes() {
    let token = secret();
    let escaped: String = token.bytes().map(|b| format!("\\u{b:04x}")).collect();
    let reflected = format!(
        r#"[{{"id":"note","revision":1,"document":{{"schema":"note/v1","text":"{escaped}"}}}}]"#
    );
    for (status, body) in [(200, reflected.as_str()), (408, ""), (502, ""), (504, "")] {
        let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let port = listener.local_addr().unwrap().port();
        let body = body.to_owned();
        let server = std::thread::spawn(move || reply(&listener, status, &body));
        let operation = if status == 200 {
            json!({"op":"list"})
        } else {
            json!({"op":"delete","id":"note","expected_revision":1})
        };
        let error = cli(
            &json!({"mode":"automation","port":port,"token":token}),
            operation,
            4,
        );
        server.join().unwrap();
        if status != 200 {
            assert!(error.as_str().unwrap().contains("write outcome unknown"));
            assert!(error.as_str().unwrap().contains(&status.to_string()));
        }
    }
}

fn reply(listener: &std::net::TcpListener, status: u16, body: &str) {
    use std::io::{Read, Write as _};
    let response = format!(
        "HTTP/1.1 {status} Test\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
        body.len()
    );

    let (mut stream, _) = listener.accept().unwrap();
    let mut request = BufReader::new(&stream);
    let mut len = 0;
    for line in request.by_ref().lines() {
        let line = line.unwrap();
        if line.is_empty() {
            break;
        }
        if let Some(value) = line.to_ascii_lowercase().strip_prefix("content-length: ") {
            len = value.parse().unwrap()
        }
    }
    request.read_exact(&mut vec![0; len]).unwrap();
    stream.write_all(response.as_bytes()).unwrap();
}

#[test]
#[ignore = "requires the built CLI"]
fn committed_write_survives_logout_failure() {
    let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
    let origin = format!("http://{}", listener.local_addr().unwrap());
    let login = json!({"owner":"u-test","expires_at":2000000000,"token":secret()});
    let server = std::thread::spawn(move || {
        reply(&listener, 200, &login.to_string());
        reply(&listener, 204, "");
        reply(&listener, 503, "");
    });
    let mut child = Command::new(std::env::var_os("CLOUD_CLI_BIN").unwrap())
        .env_clear()
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .unwrap();
    let input = json!({"backend":{"mode":"custom","origin":origin,"credentials":{"origin":origin,"email":"a@example.invalid","password":secret()}},"operation":{"op":"delete","id":"note","expected_revision":1}});
    serde_json::to_writer(child.stdin.take().unwrap(), &input).unwrap();
    let out = child.wait_with_output().unwrap();
    assert_eq!(out.status.code(), Some(5));
    assert_eq!(out.stdout, b"null\n");
    let error = String::from_utf8(out.stderr).unwrap();
    assert!(error.contains("503") && error.contains("write succeeded"));
    server.join().unwrap();
}
