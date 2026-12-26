//! Exercises the actual offline provider through the host's validated ingest path.
use serde_json::{json, Value};
use std::{
    collections::{BTreeMap, BTreeSet},
    path::{Path, PathBuf},
    sync::Arc,
    time::Duration,
};
use tiktools_core::{
    control::{
        test_support::{paths, Emitter},
        AutomationKind,
    },
    events::DomainEvent,
    AppCore, NoopMediaHost,
};
use tiktools_provider_registry::ProviderRegistry;
use tiktools_provider_sdk::api::live::{
    identity_key, LivePayload, EXTENDED_SCHEMA_VERSION, SCHEMA_VERSION,
};
use tiktools_provider_testkit::extended_live_payloads;

const ID: &str = "org.remakelive.mock";
const OWNER: &str = "provider:org.remakelive.mock";

fn copy_provider(root: &Path, manifest: &[u8]) -> PathBuf {
    let provider = root.join("provider-build");
    std::fs::create_dir_all(&provider).unwrap();
    std::fs::write(provider.join("provider.json"), manifest).unwrap();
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
    provider
}

#[tokio::test]
async fn mock_provider_connects_projects_all_events_and_cleans_up_after_failure() {
    let temp = tempfile::tempdir().unwrap();
    let profile = paths(temp.path());
    let provider = copy_provider(temp.path(), include_bytes!("../provider.json"));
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
                    assert_eq!(event.schema_version, SCHEMA_VERSION);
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

#[tokio::test]
async fn extended_mock_provider_projects_once_per_kind_and_scopes_automation() {
    let temp = tempfile::tempdir().unwrap();
    let profile = paths(temp.path());
    let flags = [
        "emoteChat",
        "reposts",
        "social",
        "envelopes",
        "control",
        "questions",
        "roomPins",
        "roomNotices",
        "banners",
        "goalUpdates",
        "linkMic",
    ];
    let mut payloads = extended_live_payloads();
    assert_eq!(payloads.len(), flags.len());
    let artwork = "https://example.invalid/emote.png";
    for payload in &mut payloads {
        match payload {
            LivePayload::EmoteChat { data } => data.emotes[0].image_url = Some(artwork.into()),
            LivePayload::Control { data } => {
                data.tips.clear();
                data.float_text.clear();
                data.perception_audience_text.clear();
            }
            _ => {}
        }
    }
    let capabilities: serde_json::Map<String, Value> = flags
        .iter()
        .map(|flag| ((*flag).into(), json!(true)))
        .collect();
    let mut manifest: Value = serde_json::from_slice(include_bytes!("../provider.json")).unwrap();
    let mut manifest_caps = vec!["live.ingest".to_owned()];
    manifest_caps.extend(flags.iter().map(|flag| format!("live.{flag}")));
    manifest["capabilities"] = json!(manifest_caps);
    let provider = copy_provider(temp.path(), &serde_json::to_vec(&manifest).unwrap());
    std::fs::write(
        provider.join("extended-fixture.json"),
        serde_json::to_vec(&json!({"capabilities": capabilities, "payloads": payloads})).unwrap(),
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
    let expected: BTreeMap<_, _> = payloads
        .iter()
        .map(|payload| (payload.event_type(), payload))
        .collect();
    core.automation_create(
        AutomationKind::Action,
        json!({
            "id": "capture", "name": "Capture", "enabled": true,
            "typeId": "core.log", "config": {"message": "{{event.type}}"}
        }),
    )
    .unwrap();
    for topic in expected.keys() {
        core.automation_create(
            AutomationKind::Event,
            json!({
                "id": format!("canonical-{topic}"), "name": topic, "trigger": topic,
                "enabled": true, "actionIds": ["capture"]
            }),
        )
        .unwrap();
        core.automation_create(AutomationKind::Event, json!({
            "id": format!("native-only-{topic}"), "name": topic, "trigger": topic,
            "enabled": true, "actionIds": ["capture"],
            "filters": [{"path": "event.platform", "operator": "eq", "value": "org.remakelive.tiktok"}]
        })).unwrap();
    }
    let mut events = core.events.subscribe_domain();
    for (stream, initial) in [("first", true), ("reconnect", false)] {
        core.connect_live_provider(ID.into(), stream.into(), "alice".into())
            .await
            .unwrap();
        let mut typed = BTreeSet::new();
        let mut canonical = BTreeSet::new();
        let mut visible = BTreeSet::new();
        tokio::time::timeout(Duration::from_secs(10), async {
            loop {
                match events.recv().await.unwrap() {
                    DomainEvent::LivePlatformEvent { event } if event.platform == OWNER => {
                        let topic = event.payload.event_type();
                        if topic == "live.disconnected" {
                            break;
                        }
                        if let Some(payload) = expected.get(topic) {
                            assert!(typed.insert(topic), "duplicate typed event {topic}");
                            assert_eq!(&event.payload, *payload);
                            assert_eq!(event.schema_version, EXTENDED_SCHEMA_VERSION);
                            assert_eq!(event.source_event_id.as_deref(), Some(topic));
                            assert_eq!(event.channel.platform, OWNER);
                            assert_eq!(event.user.as_ref().unwrap().platform, OWNER);
                        }
                    }
                    DomainEvent::LiveEvent { event_type, event } => {
                        if let Some((topic, payload)) = expected.get_key_value(event_type.as_str())
                        {
                            assert!(
                                canonical.insert(*topic),
                                "duplicate canonical event {topic}"
                            );
                            assert_eq!(event["platform"], OWNER);
                            assert_eq!(event["sourceEventId"], *topic);
                            assert_eq!(event["creator"]["uniqueId"], identity_key(OWNER, "alice"));
                            assert_eq!(event["creator"]["roomId"], "mock:alice");
                            assert_eq!(
                                event["user"]["uniqueId"],
                                identity_key(OWNER, "extended-viewer")
                            );
                            assert_eq!(event["data"]["msgId"], *topic);
                            let mut data = serde_json::to_value(payload).unwrap()["data"].clone();
                            data["method"] = json!(topic);
                            data["msgId"] = json!(topic);
                            data["isHistory"] = json!(false);
                            match *topic {
                                "live.envelope" => data["roomId"] = json!("mock:alice"),
                                "live.link_mic" => {
                                    data["linkedUsers"] = json!([{
                                        "userId": "guest", "uniqueId": identity_key(OWNER, "guest"),
                                        "nickname": "Fixture guest", "avatarUrl": null, "secUid": ""
                                    }])
                                }
                                _ => {}
                            }
                            assert_eq!(event["data"], data);
                        }
                    }
                    DomainEvent::LiveUiEvent { event } if event["platform"] == OWNER => {
                        match event["sourceType"].as_str() {
                            Some("live.control") => {
                                assert!(visible.insert("live.control"));
                                assert_eq!(event["text"], "stream paused");
                            }
                            Some("live.emote_chat") => {
                                assert!(visible.insert("live.emote_chat"));
                                assert_eq!(event["text"], "");
                                assert_eq!(event["emotes"][0]["imageUrl"], artwork);
                                assert!(event["emotes"][0].get("source").is_none());
                            }
                            _ => {}
                        }
                    }
                    _ => {}
                }
            }
        })
        .await
        .expect("extended mock session must disconnect");
        let topics: BTreeSet<_> = if initial {
            expected.keys().copied().collect()
        } else {
            BTreeSet::new()
        };
        assert_eq!(typed, topics);
        assert_eq!(canonical, topics);
        assert_eq!(
            visible,
            if initial {
                BTreeSet::from(["live.control", "live.emote_chat"])
            } else {
                BTreeSet::new()
            }
        );
    }
    tokio::time::timeout(Duration::from_secs(5), async {
        while core.automation_runs().len() < expected.len() {
            tokio::task::yield_now().await;
        }
    })
    .await
    .expect("canonical rules must run");
    core.shutdown().await;
    let run_ids: Vec<_> = core
        .automation_runs()
        .into_iter()
        .map(|run| run["eventId"].as_str().unwrap().to_owned())
        .collect();
    let expected_runs: BTreeSet<_> = expected
        .keys()
        .map(|topic| format!("canonical-{topic}"))
        .collect();
    assert_eq!(run_ids.len(), expected_runs.len());
    assert_eq!(run_ids.into_iter().collect::<BTreeSet<_>>(), expected_runs);
}
