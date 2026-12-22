//! Exercises the actual offline provider through the host's validated ingest path.
use std::{collections::BTreeSet, sync::Arc, time::Duration};
use tiktools_core::{
    control::test_support::{paths, Emitter},
    events::DomainEvent,
    AppCore, NoopMediaHost,
};
use tiktools_provider_registry::ProviderRegistry;

const ID: &str = "org.remakelive.mock";
const OWNER: &str = "provider:org.remakelive.mock";

#[tokio::test]
async fn mock_provider_connects_projects_all_events_and_cleans_up_after_failure() {
    let temp = tempfile::tempdir().unwrap();
    let profile = paths(temp.path());
    let provider = temp.path().join("provider-build");
    std::fs::create_dir_all(&provider).unwrap();
    std::fs::write(
        provider.join("provider.json"),
        include_bytes!("../provider.json"),
    )
    .unwrap();
    let name = if cfg!(windows) {
        "tiktools-provider-mock.exe"
    } else {
        "tiktools-provider-mock"
    };
    std::fs::copy(
        env!("CARGO_BIN_EXE_tiktools-provider-mock"),
        provider.join(name),
    )
    .unwrap();
    ProviderRegistry::new(profile.data.join("providers"), None)
        .link(&provider)
        .unwrap();

    let core = Arc::new(AppCore::with_paths(
        Arc::new(Emitter),
        Arc::new(NoopMediaHost),
        profile,
    ));
    let mut events = core.events.subscribe_domain();
    core.connect_live_provider(ID.into(), "primary".into(), "alice".into())
        .await
        .unwrap();
    let (payloads, disconnected) = tokio::time::timeout(Duration::from_secs(10), async {
        let mut payloads = BTreeSet::new();
        let mut disconnected = 0;
        loop {
            match events.recv().await.unwrap() {
                DomainEvent::LivePlatformEvent { event } if event.platform == OWNER => {
                    let kind = event.payload.event_type();
                    if kind == "live.chat" {
                        let emote = &event.extensions["chatEmotes"][0];
                        assert_eq!(emote["shortcode"], "Hello");
                        assert_eq!(emote["index"], 0);
                    } else {
                        assert!(!event.extensions.contains_key("chatEmotes"));
                    }
                    if kind == "live.disconnected" {
                        disconnected += 1;
                    }
                    payloads.insert(kind);
                }
                _ => {}
            }
            if disconnected == 1
                && ["live.chat", "live.follow", "live.like", "live.room_stats"]
                    .iter()
                    .all(|kind| payloads.contains(kind))
            {
                break (payloads, disconnected);
            }
        }
    })
    .await
    .expect("mock session must emit all four events and disconnect");
    assert_eq!(disconnected, 1);
    // Check for a duplicate disconnect after the supervisor receives SessionEnd.
    while let Ok(Ok(event)) = tokio::time::timeout(Duration::from_millis(50), events.recv()).await {
        if let DomainEvent::LivePlatformEvent { event } = event {
            assert!(
                !(event.platform == OWNER && event.payload.event_type() == "live.disconnected")
            );
        }
    }
    for kind in ["live.chat", "live.follow", "live.like", "live.room_stats"] {
        assert!(payloads.contains(kind));
    }
    tokio::time::timeout(Duration::from_secs(3), async {
        loop {
            if core
                .list_live_provider_sessions()
                .unwrap()
                .as_array()
                .unwrap()
                .is_empty()
            {
                break;
            }
            tokio::task::yield_now().await;
        }
    })
    .await
    .expect("the completed session must be removed");

    // The host accepts this channel length, but the real mock provider rejects it.
    // Startup must fail and release the reservation so the same stream can be reused.
    let error = core
        .connect_live_provider(ID.into(), "bad".into(), "x".repeat(129))
        .await;
    assert_eq!(error.unwrap_err().code, "unavailable");
    let malformed = core
        .connect_live_provider(ID.into(), "../bad".into(), "alice".into())
        .await;
    assert_eq!(malformed.unwrap_err().code, "invalid_params");
    core.connect_live_provider(ID.into(), "bad".into(), "alice".into())
        .await
        .unwrap();
    core.shutdown().await;
}
