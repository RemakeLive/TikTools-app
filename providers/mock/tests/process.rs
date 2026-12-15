use std::path::Path;
use std::time::Duration;

use tiktools_provider_sdk::{
    api::live::{LivePayload, PlatformIngestMessage, SCHEMA_VERSION},
    Frame, Request,
};
use tiktools_provider_testkit::ProviderProbe;

const PROVIDER_ID: &str = "org.remakelive.mock";
const TIMEOUT: Duration = Duration::from_secs(10);

fn executable() -> &'static Path {
    Path::new(env!("CARGO_BIN_EXE_tiktools-provider-mock"))
}

fn subscription() -> Request {
    Request::Subscribe {
        stream: "demo-1".to_owned(),
        channel: "demo-channel".to_owned(),
    }
}

#[tokio::test]
async fn separate_process_sends_offline_session_events_and_closes_cleanly() {
    let mut probe = ProviderProbe::start(executable(), PROVIDER_ID, subscription(), TIMEOUT)
        .await
        .unwrap();
    let Frame::Ingest { batch } = probe.next_frame().await.unwrap() else {
        panic!("provider did not start a session");
    };
    assert_eq!(batch.schema_version, SCHEMA_VERSION);
    let [PlatformIngestMessage::SessionStart {
        stream,
        channel,
        capabilities,
    }] = batch.messages.as_slice()
    else {
        panic!("unexpected initial batch");
    };
    assert_eq!(stream, "demo-1");
    assert_eq!(channel.room_id, "mock:demo-channel");
    assert!(
        capabilities.chat && capabilities.follows && capabilities.likes && capabilities.room_stats
    );

    let Frame::Ingest { batch } = probe.next_frame().await.unwrap() else {
        panic!("provider did not report events");
    };
    let payloads: Vec<_> = batch
        .messages
        .iter()
        .map(|message| match message {
            PlatformIngestMessage::Event { stream, event } => {
                assert_eq!(stream, "demo-1");
                &event.payload
            }
            _ => panic!("unexpected message during subscription"),
        })
        .collect();
    assert!(matches!(
        payloads.as_slice(),
        [
            LivePayload::Chat { .. },
            LivePayload::Follow,
            LivePayload::Like { count: 3, .. },
            LivePayload::RoomStats { viewers: 1, .. }
        ]
    ));

    let Frame::Ingest { batch } = probe.next_frame().await.unwrap() else {
        panic!("provider did not close the session");
    };
    assert!(matches!(
        batch.messages.as_slice(),
        [PlatformIngestMessage::SessionEnd { stream, error: None }] if stream == "demo-1"
    ));
    probe.finish().await.unwrap();
}

#[tokio::test]
async fn refuses_wrong_provider_identity_and_malformed_subscription() {
    let result =
        ProviderProbe::start(executable(), "unknown-provider", subscription(), TIMEOUT).await;
    assert_eq!(
        result.err().unwrap().kind(),
        std::io::ErrorKind::InvalidData
    );
    let mut probe = ProviderProbe::start(
        executable(),
        PROVIDER_ID,
        Request::Subscribe {
            stream: "../invalid".to_owned(),
            channel: "demo-channel".to_owned(),
        },
        TIMEOUT,
    )
    .await
    .unwrap();
    assert!(matches!(
        probe.next_frame().await.unwrap(),
        Frame::Failure { .. }
    ));
    probe.finish().await.unwrap();
}
