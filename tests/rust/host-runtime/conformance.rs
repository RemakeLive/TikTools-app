//! Run from the pinned host workspace with run.sh, without linking RemakeLive Studio.
use futures_util::{SinkExt, StreamExt};
use remakelive_host::{ipc, rpc, stdio, websocket, Dispatch, HostBuilder};
use serde_json::{json, Value};
use std::{
    io::Write,
    process::{Command, Stdio},
};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio_tungstenite::{
    tungstenite::{protocol::Role, Message},
    WebSocketStream,
};

const LIMIT: usize = 4096;
fn host() -> impl Dispatch {
    HostBuilder::new(3)
        .command("add", |base, n| async move {
            Ok(json!(*base + n.as_i64().ok_or("expected integer")?))
        })
        .build()
}

fn lines(bytes: &[u8]) -> Vec<Value> {
    std::str::from_utf8(bytes)
        .unwrap()
        .lines()
        .map(|line| serde_json::from_str(line).unwrap())
        .collect()
}

#[tokio::main(flavor = "current_thread")]
async fn main() {
    if std::env::args().nth(1).as_deref() == Some("--stdio") {
        stdio::serve(&host(), LIMIT).await.unwrap();
        return;
    }
    let requests = [
        r#"{"jsonrpc":"2.0","method":"add","id":"α","params":4}"#,
        "{",
        r#"{"jsonrpc":"2.0","method":"missing","id":2}"#,
        r#"{"jsonrpc":"2.0","method":"add","id":3,"params":"bad"}"#,
        r#"{"jsonrpc":"2.0","method":"add","id":4,"params":-1}"#,
    ];
    let mut expected = vec![];
    for raw in requests {
        expected.push(rpc::handle(&host(), raw.as_bytes()).await);
    }
    assert_eq!(expected[0], json!({"jsonrpc":"2.0","id":"α","result":7}));
    for (i, code) in [(1, -32700), (2, -32601), (3, -32000)] {
        assert_eq!(expected[i]["error"]["code"], code);
    }
    assert_eq!(expected[4]["result"], 2);
    let wire = requests.join("\n") + "\n";
    let mut child = Command::new(std::env::current_exe().unwrap())
        .arg("--stdio")
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .spawn()
        .unwrap();
    child
        .stdin
        .take()
        .unwrap()
        .write_all(wire.as_bytes())
        .unwrap();
    let output = child.wait_with_output().unwrap();
    assert!(output.status.success());
    assert_eq!(lines(&output.stdout), expected);

    let (server, mut client) = tokio::net::UnixStream::pair().unwrap();
    let task = tokio::spawn(async move { ipc::serve(server, &host(), LIMIT).await });
    client.write_all(wire.as_bytes()).await.unwrap();
    client.shutdown().await.unwrap();
    let mut bytes = vec![];
    client.read_to_end(&mut bytes).await.unwrap();
    task.await.unwrap().unwrap();
    assert_eq!(lines(&bytes), expected);

    let (a, b) = tokio::io::duplex(LIMIT);
    let server = WebSocketStream::from_raw_socket(a, Role::Server, None).await;
    let mut client = WebSocketStream::from_raw_socket(b, Role::Client, None).await;
    let task = tokio::spawn(async move { websocket::serve(server, &host(), LIMIT).await });
    for (raw, reply) in requests.iter().zip(&expected) {
        client.send(Message::Text((*raw).into())).await.unwrap();
        let frame = client.next().await.unwrap().unwrap();
        assert_eq!(
            &serde_json::from_str::<Value>(frame.to_text().unwrap()).unwrap(),
            reply
        );
    }
    client.close(None).await.unwrap();
    task.await.unwrap().unwrap();
    println!("stdio, local IPC and WebSocket passed");
    #[cfg(feature = "webview")]
    check_webview(&requests, &expected).await;
}

#[cfg(feature = "webview")]
async fn check_webview(requests: &[&str], expected: &[Value]) {
    use gtk::prelude::*;
    use remakelive_host::webview::{self, gtk3 as gtk};
    gtk::init().unwrap();
    let window = gtk::Window::new(gtk::WindowType::Toplevel);
    let (tx, mut rx) = tokio::sync::mpsc::channel(2);
    let builder = remakelive_webview::WebViewBuilder::new()
        .with_url("remake-conformance://app/index.html")
        .with_navigation_handler(|url| url == "remake-conformance://app/index.html")
        .with_custom_protocol("remake-conformance".into(), |_, _| {
            remakelive_webview::http::Response::builder()
                .header("content-type", "text/html")
                .body(std::borrow::Cow::Borrowed(
                    (r#"<meta charset="utf-8"><script>
        window.receive = raw => window.ipc.postMessage(JSON.stringify(JSON.parse(raw)));
        window.ipc.postMessage("ready");
        </script>"#)
                        .as_bytes(),
                ))
                .unwrap()
        });
    let builder = webview::bridge(builder, move |s| {
        let _ = tx.try_send(s.to_owned());
    });
    let view = webview::gtk(builder, &window).unwrap();
    window.show_all();
    let mut next = || loop {
        if let Ok(message) = rx.try_recv() {
            break message;
        }
        gtk::main_iteration();
    };
    assert_eq!(next(), "ready");
    let dispatcher = host();
    for (raw, wanted) in requests.iter().zip(expected) {
        let arg = json!(raw);
        view.evaluate_script(&format!("window.ipc.postMessage({arg})"))
            .unwrap();
        let received = next();
        assert_eq!(received, *raw);
        let reply = rpc::handle(&dispatcher, received.as_bytes()).await;
        let arg = json!(reply.to_string());
        view.evaluate_script(&format!("window.receive({arg})"))
            .unwrap();
        assert_eq!(&serde_json::from_str::<Value>(&next()).unwrap(), wanted);
    }
    println!("WebKitGTK round trips passed");
}
