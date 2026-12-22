//! Real IPC fixture for graceful drain and unconfirmed provider termination.
#![cfg(unix)]
use std::{os::unix::fs::PermissionsExt, sync::Arc, time::Duration};
use tiktools_core::{
    control::test_support::{paths, Emitter},
    events::DomainEvent,
    AppCore, NoopMediaHost,
};
use tiktools_provider_registry::ProviderRegistry;
use tiktools_provider_sdk::api::live::LivePayload;

const ID: &str = "org.remakelive.drainfixture";
const OWNER: &str = "provider:org.remakelive.drainfixture";
const SCRIPT: &str = r##"#!/usr/bin/env python3
import json
import struct
import sys
import time

out = sys.stdout.buffer
inp = sys.stdin.buffer

def frame(value):
    body = json.dumps(value).encode()
    return struct.pack('>I', len(body)) + body

def send(data):
    out.write(data)
    out.flush()

def batch(message):
    message['stream'] = stream
    return frame({'kind': 'ingest', 'batch': {'schemaVersion': 1, 'messages': [message]}})

send(frame({'kind': 'hello', 'id': 'org.remakelive.drainfixture', 'protocol': 1}))
n = struct.unpack('>I', inp.read(4))[0]
request = json.loads(inp.read(n))
stream = request['stream']
channel = request['channel']
start = batch({
    'kind': 'session_start',
    'channel': {'id': channel, 'handle': channel, 'roomId': 'room'},
    'capabilities': {'chat': True},
})
if channel != 'graceful':
    send(start)
    if channel != 'abrupt':
        inp.read(1)
    if channel == 'idle':
        send(batch({'kind': 'session_end', 'error': None}))
    if channel == 'timeout':
        time.sleep(30)
    sys.exit(0)

message = batch({
    'kind': 'event',
    'event': {
        'sourceEventId': 'last',
        'user': {'id': 'u', 'handle': 'u', 'displayName': 'User'},
        'payload': {'kind': 'chat', 'comment': 'drained'},
    },
})
# Deliver a partial second frame together with SessionStart.
send(start + message[:6])
inp.read(1)
send(message[6:] + batch({'kind': 'session_end', 'error': None}))
"##;

fn fixture() -> (tempfile::TempDir, Arc<AppCore>) {
    let root = tempfile::tempdir().unwrap();
    let profile = paths(root.path());
    let dir = root.path().join("provider");
    std::fs::create_dir_all(&dir).unwrap();
    std::fs::write(
        dir.join("provider.json"),
        r#"{
            "schemaVersion": 1,
            "id": "org.remakelive.drainfixture",
            "name": "Drain fixture",
            "version": "1.0.0",
            "protocol": 1,
            "executable": "fixture",
            "capabilities": ["live.ingest", "live.chat"]
        }"#,
    )
    .unwrap();
    let executable = dir.join("fixture");
    std::fs::write(&executable, SCRIPT).unwrap();
    std::fs::set_permissions(&executable, std::fs::Permissions::from_mode(0o755)).unwrap();
    ProviderRegistry::new(profile.data.join("providers"), None)
        .link(&dir)
        .unwrap();
    let core = Arc::new(AppCore::with_paths(
        Arc::new(Emitter),
        Arc::new(NoopMediaHost),
        profile,
    ));
    (root, core)
}

#[tokio::test]
async fn idle_provider_stops_without_waiting_for_another_chat_message() {
    let (_root, core) = fixture();
    let mut bus = core.events.subscribe_domain();
    tokio::time::timeout(Duration::from_secs(5), async {
        core.connect_live_provider(ID.into(), "main".into(), "idle".into())
            .await
            .unwrap();
        core.disconnect_live_provider(ID, "main").unwrap();
        loop {
            if let DomainEvent::LivePlatformSession { session } = bus.recv().await.unwrap() {
                if session.platform == OWNER && session.ended {
                    assert!(session.error.is_none());
                    break;
                }
            }
        }
        core.shutdown().await;
    })
    .await
    .expect("idle transport must acknowledge and release the session");
}

#[tokio::test]
async fn stop_drains_a_partial_frame_before_clean_end() {
    let (_root, core) = fixture();
    let mut bus = core.events.subscribe_domain();
    core.connect_live_provider(ID.into(), "main".into(), "graceful".into())
        .await
        .unwrap();
    core.disconnect_live_provider(ID, "main").unwrap();
    // Session notifications use the reliable lane and can overtake data.
    // Check ordering against the disconnect on the same lane as chat.
    let (mut chat, mut disconnected, mut ended) = (false, false, false);
    tokio::time::timeout(Duration::from_secs(5), async {
        while !disconnected || !ended {
            match bus.recv().await.unwrap() {
                DomainEvent::LivePlatformEvent { event } if event.platform == OWNER => {
                    match event.payload {
                        LivePayload::Chat { comment } => {
                            assert_eq!(comment, "drained");
                            chat = true;
                        }
                        LivePayload::Disconnected => {
                            assert!(chat, "event must precede disconnect");
                            disconnected = true;
                        }
                        _ => {}
                    }
                }
                DomainEvent::LivePlatformSession { session }
                    if session.platform == OWNER && session.ended =>
                {
                    assert!(session.error.is_none(), "clean stop must not report loss");
                    ended = true;
                }
                _ => {}
            }
        }
    })
    .await
    .expect("drained event and explicit SessionEnd");
    core.shutdown().await;
}

#[tokio::test]
async fn unexpected_eof_marks_the_session_as_loss_unconfirmed() {
    assert_unconfirmed("abrupt").await;
}

#[tokio::test]
async fn disconnect_without_acknowledgment_is_not_clean() {
    assert_unconfirmed("noack").await;
}

#[tokio::test]
async fn unresponsive_provider_has_a_bounded_drain() {
    assert_unconfirmed("timeout").await;
}

async fn assert_unconfirmed(channel: &str) {
    let (_root, core) = fixture();
    let mut bus = core.events.subscribe_domain();
    core.connect_live_provider(ID.into(), "main".into(), channel.into())
        .await
        .unwrap();
    if channel != "abrupt" {
        core.disconnect_live_provider(ID, "main").unwrap();
    }
    let terminal = tokio::time::timeout(Duration::from_secs(5), async {
        loop {
            if let DomainEvent::LivePlatformSession { session } = bus.recv().await.unwrap() {
                if session.platform == OWNER && session.ended {
                    break session;
                }
            }
        }
    })
    .await
    .expect("unconfirmed EOF must end the session");
    assert_eq!(terminal.error.unwrap().code, "provider_loss_unconfirmed");
    core.shutdown().await;
}
