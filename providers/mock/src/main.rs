//! Deterministic, offline sample of the RemakeLive Studio LIVE provider protocol.

use std::io;

use tiktools_provider_sdk::{
    api::{
        live::{
            Capabilities, ChannelInput, LiveEventInput, LivePayload, PlatformIngestMessage,
            ViewerInput, MAX_STREAM_CHARS,
        },
        ProviderError,
    },
    Frame, Request, Session,
};

const ID: &str = "org.remakelive.mock";

#[tokio::main(flavor = "current_thread")]
async fn main() -> io::Result<()> {
    let (session, request) = Session::accept(ID).await?;
    match request {
        Request::Subscribe { stream, channel } if valid_subscription(&stream, &channel) => {
            subscribe(session, stream, channel).await
        }
        Request::SubscribeV2 { stream, channel } if valid_subscription(&stream, &channel) => {
            subscribe_extended_fixture(session, stream, channel).await
        }
        Request::Subscribe { .. } | Request::SubscribeV2 { .. } => {
            fail(session, "invalid demonstration stream or channel").await
        }
        _ => fail(session, "mock provider supports live.ingest subscriptions").await,
    }
}

fn valid_subscription(stream: &str, channel: &str) -> bool {
    !stream.is_empty()
        && stream.len() <= MAX_STREAM_CHARS
        && stream
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_' | b'.'))
        && !channel.is_empty()
        && channel.trim() == channel
        && channel.len() <= 128
        && !channel.chars().any(char::is_control)
}

async fn fail(mut session: Session, message: &str) -> io::Result<()> {
    session
        .send(Frame::Failure {
            error: ProviderError::Task(message.to_owned()),
        })
        .await
}

async fn subscribe(mut session: Session, stream: String, channel: String) -> io::Result<()> {
    session
        .ingest(vec![PlatformIngestMessage::SessionStart {
            stream: stream.clone(),
            channel: ChannelInput {
                id: channel.clone(),
                room_id: format!("mock:{channel}"),
                handle: channel,
            },
            capabilities: Capabilities {
                chat: true,
                follows: true,
                likes: true,
                room_stats: true,
                ..Capabilities::default()
            },
        }])
        .await?;

    let viewer = ViewerInput {
        id: "demo-viewer".into(),
        handle: "demo_viewer".into(),
        display_name: "Demo Viewer".into(),
        avatar_url: None,
    };
    let events = [
        (
            "chat-1",
            Some(viewer.clone()),
            LivePayload::Chat {
                comment: "Hello from the offline LIVE provider.".into(),
            },
        ),
        ("follow-1", Some(viewer.clone()), LivePayload::Follow),
        (
            "like-1",
            Some(viewer),
            LivePayload::Like {
                count: 3,
                total: Some(3),
            },
        ),
        (
            "stats-1",
            None,
            LivePayload::RoomStats {
                viewers: 1,
                total_users: Some(1),
            },
        ),
    ];
    session
        .ingest(
            events
                .into_iter()
                .map(|(id, user, payload)| PlatformIngestMessage::Event {
                    stream: stream.clone(),
                    event: Box::new(LiveEventInput {
                        source_event_id: Some(id.into()),
                        occurred_at: None,
                        is_history: false,
                        user,
                        extensions: if matches!(&payload, LivePayload::Chat { .. }) {
                            serde_json::Map::from_iter([(
                                "chatEmotes".into(),
                                serde_json::json!([{
                                    "id": "demo-wave",
                                    "shortcode": "Hello",
                                    "index": 0,
                                    "imageUrl": "https://example.invalid/wave.png"
                                }]),
                            )])
                        } else {
                            Default::default()
                        },
                        payload,
                    }),
                })
                .collect(),
        )
        .await?;
    session
        .ingest(vec![PlatformIngestMessage::SessionEnd {
            stream,
            error: None,
        }])
        .await
}

// The installed demo has no extended capabilities. An integration test can opt in
// with an isolated manifest and a JSON fixture beside its copy of the executable.
async fn subscribe_extended_fixture(
    mut session: Session,
    stream: String,
    channel: String,
) -> io::Result<()> {
    #[derive(serde::Deserialize)]
    struct Fixture {
        capabilities: Capabilities,
        payloads: Vec<LivePayload>,
    }

    let path = std::env::current_exe()?.with_file_name("extended-fixture.json");
    let bytes = match std::fs::read(path) {
        Ok(bytes) => bytes,
        Err(_) => return fail(session, "extended LIVE fixture unavailable").await,
    };
    let fixture: Fixture = serde_json::from_slice(&bytes)?;
    let viewer = ViewerInput {
        id: "extended-viewer".into(),
        handle: "extended_viewer".into(),
        display_name: "Extended Viewer".into(),
        avatar_url: None,
    };
    let mut messages = vec![PlatformIngestMessage::SessionStart {
        stream: stream.clone(),
        channel: ChannelInput {
            id: channel.clone(),
            room_id: format!("mock:{channel}"),
            handle: channel,
        },
        capabilities: fixture.capabilities,
    }];
    for payload in fixture.payloads {
        let message = PlatformIngestMessage::Event {
            stream: stream.clone(),
            event: Box::new(LiveEventInput {
                source_event_id: Some(payload.event_type().into()),
                occurred_at: None,
                is_history: false,
                user: Some(viewer.clone()),
                extensions: Default::default(),
                payload,
            }),
        };
        messages.extend([message.clone(), message]);
    }
    messages.push(PlatformIngestMessage::SessionEnd {
        stream,
        error: None,
    });
    session.ingest(messages).await
}
