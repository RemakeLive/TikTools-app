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
use tiktools_minimal_cloud::{Backup, Client, Document, Error, Write};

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
    let mut cmd = Command::new(std::env::var_os("MINIMAL_CLOUD_BIN").unwrap());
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
    let mut server = Server(command("serve", root).spawn().unwrap());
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
