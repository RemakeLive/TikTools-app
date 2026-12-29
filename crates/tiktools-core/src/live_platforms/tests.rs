use super::*;
use crate::services::NoopMediaHost;
use serde_json::{json, Value};
use std::path::PathBuf;
use tiktools_live::identity_key;

use crate::control::test_support::Emitter;

fn fixture(capabilities: Vec<&str>) -> (Arc<AppCore>, PathBuf) {
    let root = std::env::temp_dir().join(format!("tiktools-live-platforms-{}", fastrand::u128(..)));
    let directory = root.join("packages/acme.twitch");
    std::fs::create_dir_all(&directory).unwrap();
    std::fs::write(directory.join("entry.bin"), b"fixture").unwrap();
    std::fs::write(
        directory.join("plugin.json"),
        json!({
            "schemaVersion":3,
            "id":"acme.twitch",
            "name":"Fixture Twitch",
            "version":"1.0.0",
            "runtime":"process",
            "entry":"entry.bin",
            "capabilities":capabilities,
            "eventTypes":[{"type":"platform.live.ingest","title":{"default":"Live ingest"}}]
        })
        .to_string(),
    )
    .unwrap();
    let paths = crate::control::test_support::paths_with_dirs(&root, "packages", "builtin");
    let core = Arc::new(AppCore::with_paths(
        Arc::new(Emitter),
        Arc::new(NoopMediaHost),
        paths,
    ));
    (core, root)
}

fn batch(messages: Value) -> Value {
    json!({"schemaVersion":1,"messages":messages})
}

fn session_start() -> Value {
    json!({
        "kind":"session_start",
        "stream":"main",
        "channel":{"id":"channel-1","handle":"streamer","roomId":"room-1"},
        "capabilities":{"chat":true,"follows":true,"gifts":true,"likes":true,"shares":true,"joins":true,"roomStats":true}
    })
}

fn chat(source: &str) -> Value {
    chat_text(source, "hello")
}

fn chat_text(source: &str, text: &str) -> Value {
    json!({
        "kind":"event",
        "stream":"main",
        "event":{
            "sourceEventId":source,
            "user":{"id":"user-1","handle":"viewer","displayName":"Viewer"},
            "payload":{"kind":"chat","comment":text}
        }
    })
}

fn decision_snapshot(action: &str, targets: &str) -> Value {
    json!({
        "actions": [{
            "id":"decide", "name":"Decide", "enabled": true,
            "typeId":"core.decision",
            "config":{"action":action,"targets":targets,"reason":"bad-term"}
        }],
        "events": [{
            "id":"decision-rule", "enabled":true, "trigger":"live.chat",
            "filters":[{"path":"event.data.comment","operator":"contains","value":"bad"}],
            "actionIds":["decide"]
        }]
    })
}

#[tokio::test]
async fn validated_batches_create_sessions_feed_rows_and_deduplicate_sources() {
    let (core, root) = fixture(vec!["events.publish", "live.ingest"]);
    assert!(core.plugins.get("acme.twitch").is_some());

    let outcome = core
        .ingest_live_platform_batch(
            "acme.twitch",
            batch(json!([session_start(), chat("source-1")])),
        )
        .await
        .expect("valid batch");
    assert_eq!(outcome.accepted, 2);
    assert_eq!(outcome.rejected, 0);
    let sessions = core.live_platform_sessions();
    assert_eq!(sessions.len(), 1);
    assert_eq!(sessions[0].platform, "acme.twitch");
    assert_eq!(sessions[0].channel.as_ref().unwrap().handle, "streamer");

    let creator = identity_key("acme.twitch", "channel-1");
    let feed = core
        .events
        .creator_feed(&creator, None, 0, 10, 64 * 1024)
        .expect("creator feed");
    assert!(feed.events.iter().any(|event| {
        event.kind == "chat"
            && event.text == "hello"
            && event.author == identity_key("acme.twitch", "user-1")
    }));

    let duplicate = core
        .ingest_live_platform_batch("acme.twitch", batch(json!([chat("source-1")])))
        .await
        .expect("duplicate batch");
    assert_eq!(duplicate.duplicates, 1);
    assert_eq!(duplicate.accepted, 0);

    // Equal content from the same viewer is a new observation with a new source ID.
    let replay = core
        .ingest_live_platform_batch(
            "acme.twitch",
            batch(json!([
                chat("source-2"),
                chat("source-1"),
                chat("source-2")
            ])),
        )
        .await
        .unwrap();
    assert_eq!((replay.accepted, replay.duplicates), (1, 2));
    let feed = core
        .events
        .creator_feed(&creator, None, 0, 10, 64 * 1024)
        .unwrap();
    assert_eq!(
        feed.events
            .iter()
            .filter(|event| event.kind == "chat" && event.text == "hello")
            .count(),
        2
    );

    // A full cache must still recognize its oldest live entry. Fill the
    // remaining slots directly so the regression does not emit 50k events.
    {
        let mut seen = recover_mutex(&core.live_platforms.dedup, "live platform dedup");
        let oldest = seen.1.front().unwrap().clone();
        assert_eq!(oldest.source, "source-1");
        for index in seen.0.len()..DEDUP_CAPACITY {
            let key = DedupKey {
                source: format!("filler-{index}"),
                ..oldest.clone()
            };
            seen.0.insert(key.clone(), Instant::now());
            seen.1.push_back(key);
        }
    }
    let retry = core
        .ingest_live_platform_batch("acme.twitch", batch(json!([chat("source-1")])))
        .await
        .unwrap();
    assert_eq!((retry.accepted, retry.duplicates), (0, 1));
    let viewer = core
        .points
        .viewer(&identity_key("acme.twitch", "user-1"))
        .unwrap();
    assert_eq!(viewer["totalChats"], 2);
    assert_eq!(viewer["points"], 2.0);

    let _ = std::fs::remove_dir_all(root);
}

#[tokio::test]
async fn ingest_requires_capability_validates_payloads_and_never_accepts_raw_live_events() {
    let (core, root) = fixture(vec!["events.publish"]);
    let error = core
        .ingest_live_platform_batch("acme.twitch", batch(json!([session_start()])))
        .await
        .expect_err("live.ingest is required");
    assert!(error.contains("capability") || error.contains("live.ingest"));
    let _ = std::fs::remove_dir_all(root);

    let (core, root) = fixture(vec!["events.publish", "live.ingest"]);
    let mut invalid = chat("bad");
    invalid["event"]["payload"]["comment"] = json!("x".repeat(5000));
    let outcome = core
        .ingest_live_platform_batch(
            "acme.twitch",
            batch(json!([session_start(), invalid, chat("good")])),
        )
        .await
        .expect("per-message validation outcome");
    assert_eq!(outcome.accepted, 2);
    assert_eq!(outcome.rejected, 1);
    let _ = std::fs::remove_dir_all(root);
}

#[tokio::test]
async fn generic_ingress_rejects_the_reserved_native_platform() {
    let (core, root) = fixture(vec!["events.publish", "live.ingest"]);
    let messages = batch(json!([session_start(), chat("source")]));
    let error = core
        .ingest_validated_platform_batch(
            TIKTOK_PROVIDER_ID,
            serde_json::from_value(messages.clone()).unwrap(),
        )
        .await
        .unwrap_err();
    assert_eq!(error, "the native LIVE platform uses dedicated ingress");
    assert!(core.live_platform_sessions().is_empty());

    let outcome = core
        .ingest_live_platform_batch("acme.twitch", messages)
        .await
        .unwrap();
    assert_eq!(outcome.accepted, 2);
    core.shutdown().await;
    let _ = std::fs::remove_dir_all(root);
}

#[tokio::test]
async fn fast_decision_lane_suppresses_platform_feed_rows() {
    let (core, root) = fixture(vec!["events.publish", "live.ingest"]);
    core.automation
        .replace_snapshot(&decision_snapshot("suppress", "feed"));
    let outcome = core
        .ingest_live_platform_batch(
            "acme.twitch",
            batch(json!([session_start(), chat_text("bad-1", "bad hello")])),
        )
        .await
        .expect("valid batch");
    assert_eq!(outcome.accepted, 2);

    let creator = identity_key("acme.twitch", "channel-1");
    let feed = core
        .events
        .creator_feed(&creator, None, 0, 10, 64 * 1024)
        .expect("creator feed");
    assert!(!feed.events.iter().any(|event| event.text == "bad hello"));
    assert_eq!(
        core.automation_state
            .decision_fast_hidden
            .load(std::sync::atomic::Ordering::Relaxed),
        1
    );
    let _ = std::fs::remove_dir_all(root);
}

#[tokio::test]
async fn fast_decision_lane_redacts_platform_feed_text_without_hiding_shell() {
    let (core, root) = fixture(vec!["events.publish", "live.ingest"]);
    core.automation
        .replace_snapshot(&decision_snapshot("redact", "feed"));
    let mut message = chat_text("bad-1", "bad hello");
    message["event"]["extensions"] = json!({"chatEmotes":[
        {"id":"word","shortcode":"bad","index":0,"imageUrl":"https://example.org/bad.png"}
    ]});
    let outcome = core
        .ingest_live_platform_batch("acme.twitch", batch(json!([session_start(), message])))
        .await
        .expect("valid batch");
    assert_eq!(outcome.accepted, 2);

    let creator = identity_key("acme.twitch", "channel-1");
    let feed = core
        .events
        .creator_feed(&creator, None, 0, 10, 64 * 1024)
        .expect("creator feed");
    let row = feed
        .events
        .iter()
        .find(|event| event.kind == "chat")
        .expect("redacted chat shell remains in feed");
    assert_eq!(row.text, "");
    let feed = core.events.feed_backfill(0, 10);
    let chat = feed
        .events
        .iter()
        .find(|row| row.event["kind"] == "chat")
        .unwrap();
    assert_eq!(chat.event["emotes"], json!([]));
    assert_eq!(
        core.automation_state
            .decision_fast_redacted
            .load(std::sync::atomic::Ordering::Relaxed),
        1
    );
    let _ = std::fs::remove_dir_all(root);
}

#[tokio::test]
async fn session_error_updates_and_terminal_errors_have_distinct_lifecycle() {
    let (core, root) = fixture(vec!["events.publish", "live.ingest"]);
    let mut domain = core.events.subscribe_domain();
    let owner = "acme.twitch";
    core.ingest_live_platform_batch(owner, batch(json!([session_start()])))
        .await
        .unwrap();
    core.ingest_live_platform_batch(
        owner,
        batch(json!([{
            "kind":"session_state", "stream":"main", "state":"error",
            "error":{"code":"temporary", "message":"retrying"}
        }])),
    )
    .await
    .unwrap();
    core.ingest_live_platform_batch(
        owner,
        batch(json!([{
            "kind":"session_end", "stream":"main",
            "error":{"code":"transport", "message":"closed"}
        }])),
    )
    .await
    .unwrap();
    let mut snapshots = Vec::new();
    while let Ok(event) = domain.try_recv() {
        if let crate::events::DomainEvent::LivePlatformSession { session } = event {
            snapshots.push(session);
        }
    }
    let active = snapshots
        .iter()
        .find(|s| s.error.as_ref().is_some_and(|e| e.code == "temporary"))
        .unwrap();
    assert_eq!(active.state, SessionState::Error);
    assert!(!active.ended);
    let ended = snapshots
        .iter()
        .find(|s| s.error.as_ref().is_some_and(|e| e.code == "transport"))
        .unwrap();
    assert_eq!(ended.state, SessionState::Error);
    assert!(ended.ended);
    assert!(core.live_platform_sessions().is_empty());
    core.shutdown().await;
    drop(core);
    let _ = std::fs::remove_dir_all(root);
}

#[tokio::test]
async fn delayed_stop_cannot_cancel_the_replacement_session() {
    use tokio_util::sync::CancellationToken;
    let (core, root) = fixture(vec!["events.publish", "live.ingest"]);
    let owner = "provider:acme.test";
    let provider = "acme.test";
    let stream = "main";
    let start: tiktools_live::LiveIngestBatch =
        serde_json::from_value(batch(json!([session_start()]))).unwrap();
    assert_eq!(
        core.ingest_validated_platform_batch(owner, start.clone())
            .await
            .unwrap()
            .accepted,
        1
    );
    let previous = core.live_platform_sessions()[0].session_id.clone();
    let end = tiktools_live::LiveIngestBatch::new(vec![
        tiktools_live::PlatformIngestMessage::SessionEnd {
            stream: stream.into(),
            error: None,
        },
    ]);
    assert_eq!(
        core.ingest_validated_platform_batch(owner, end)
            .await
            .unwrap()
            .accepted,
        1
    );
    assert_eq!(
        core.ingest_validated_platform_batch(owner, start)
            .await
            .unwrap()
            .accepted,
        1
    );
    let current = core.live_platform_sessions()[0].session_id.clone();
    assert_ne!(current, previous);
    let token = CancellationToken::new();
    recover_mutex(&core.live_platforms.sidecars, "provider processes")
        .insert((provider.into(), stream.into()), (1, token.clone()));
    let stale = core
        .disconnect_live_provider_checked(provider, stream, Some(&previous))
        .unwrap_err();
    assert_eq!(stale.code, "conflict");
    assert!(!token.is_cancelled());
    core.disconnect_live_provider_checked(provider, stream, Some(&current))
        .unwrap();
    assert!(token.is_cancelled());
    let legacy = CancellationToken::new();
    recover_mutex(&core.live_platforms.sidecars, "provider processes")
        .insert((provider.into(), stream.into()), (2, legacy.clone()));
    core.disconnect_live_provider_checked(provider, stream, None)
        .unwrap();
    assert!(legacy.is_cancelled());
    recover_mutex(&core.live_platforms.sidecars, "provider processes").clear();
    core.shutdown().await;
    drop(core);
    let _ = std::fs::remove_dir_all(root);
}

#[tokio::test]
async fn chat_occurrences_reach_feed_and_automation_only_at_verified_utf16_offsets() {
    let (core, root) = fixture(vec!["events.publish", "live.ingest"]);
    let mut domain = core.events.subscribe_domain();
    let text = "🙂 Kappa Kappa Kappa";
    let mut message = chat_text("emotes", text);
    message["event"]["isHistory"] = json!(true);
    let item = |index| json!({"id":"25","shortcode":"Kappa","index":index,"imageUrl":"https://example.org/k.png"});
    let mut invalid = item(9);
    invalid["imageUrl"] = json!("file:///image.png");
    message["event"]["extensions"] = json!({"chatEmotes":[
        item(1), item(3), item(3), invalid, item(15), item(200)
    ]});
    core.ingest_live_platform_batch("acme.twitch", batch(json!([session_start(), message])))
        .await
        .unwrap();

    let feed = core.events.feed_backfill(0, 10);
    let chat = feed
        .events
        .iter()
        .find(|row| row.event["kind"] == "chat")
        .unwrap();
    assert_eq!(chat.event["text"], text);
    assert_eq!(chat.event["emotes"].as_array().unwrap().len(), 2);
    assert_eq!(chat.event["emotes"][0]["source"], "provider");
    assert_eq!(chat.event["emotes"][1]["index"], 15);
    let mut data = Value::Null;
    while let Ok(event) = domain.try_recv() {
        if let crate::events::DomainEvent::LiveEvent { event_type, event } = event {
            if event_type == "live.chat" {
                data = event["data"].clone();
            }
        }
    }
    assert_eq!(data["comment"], text);
    assert_eq!(data["emotes"], json!([item(3), item(15)]));
    let _ = std::fs::remove_dir_all(root);
}

#[tokio::test]
async fn repeated_start_preserves_the_room_capabilities_and_reconnect_state() {
    let (core, root) = fixture(vec!["events.publish", "live.ingest"]);
    let owner = "acme.twitch";
    let mut domain = core.events.subscribe_domain();
    let mut changed_room = session_start();
    changed_room["channel"]["roomId"] = json!("another-room");
    let mut changed_caps = session_start();
    changed_caps["capabilities"]["subscriptions"] = json!(true);
    let outcome = core.ingest_live_platform_batch(owner, batch(json!([
        session_start(),
        {"kind":"session_state","stream":"main","state":"reconnecting","reconnectAttempt":1},
        session_start(), changed_room, changed_caps, chat("offline")
    ]))).await.unwrap();
    assert_eq!(
        (outcome.accepted, outcome.duplicates, outcome.rejected),
        (2, 1, 3)
    );
    let sessions = core.live_platform_sessions();
    let session = &sessions[0];
    assert_eq!(session.state, SessionState::Reconnecting);
    assert_eq!(session.channel.as_ref().unwrap().room_id, "room-1");
    assert!(!session.capabilities.subscriptions);
    let mut connections = 0;
    while let Ok(event) = domain.try_recv() {
        if let crate::events::DomainEvent::LivePlatformEvent { event } = event {
            assert_eq!(event.session_id, session.session_id);
            assert!(matches!(
                event.payload,
                tiktools_live::LivePayload::Connected
            ));
            connections += 1;
        }
    }
    assert_eq!(connections, 1);
    drop(core);
    let _ = std::fs::remove_dir_all(root);
}

#[tokio::test]
async fn only_session_end_emits_disconnect_and_releases_the_stream() {
    let (core, root) = fixture(vec!["events.publish", "live.ingest"]);
    let owner = "acme.twitch";
    let mut domain = core.events.subscribe_domain();
    let lifecycle = |kind: &str| {
        json!({
            "kind":"event", "stream":"main","event":{"payload":{"kind":kind}}
        })
    };
    let outcome = core
        .ingest_live_platform_batch(
            owner,
            batch(json!([
                session_start(), lifecycle("connected"), lifecycle("disconnected"),
                {"kind":"session_state","stream":"main","state":"disconnected"},
                chat("still-active"), {"kind":"session_end","stream":"main"}
            ])),
        )
        .await
        .unwrap();
    assert_eq!((outcome.accepted, outcome.rejected), (3, 3));
    assert!(core.live_platform_sessions().is_empty());
    let mut payloads = Vec::new();
    while let Ok(event) = domain.try_recv() {
        if let crate::events::DomainEvent::LivePlatformEvent { event } = event {
            payloads.push(event.payload.event_type());
        }
    }
    assert_eq!(
        payloads,
        ["live.connected", "live.chat", "live.disconnected"]
    );
    drop(core);
    let _ = std::fs::remove_dir_all(root);
}

#[tokio::test]
async fn history_carries_host_identity_and_cannot_award_points_on_retry() {
    let (core, root) = fixture(vec!["events.publish", "live.ingest"]);
    let owner = "acme.twitch";
    let mut domain = core.events.subscribe_domain();
    let mut history = chat("archive");
    history["event"]["isHistory"] = json!(true);
    history["event"]["extensions"] = json!({
        "platform":"other","sessionId":"other","connectionId":"other","roomId":"other"
    });
    let outcome = core
        .ingest_live_platform_batch(
            owner,
            batch(json!([
                session_start(),
                history,
                chat("archive"),
                chat("fresh")
            ])),
        )
        .await
        .unwrap();
    assert_eq!((outcome.accepted, outcome.duplicates), (3, 1));
    let sessions = core.live_platform_sessions();
    let mut found = false;
    while let Ok(event) = domain.try_recv() {
        if let crate::events::DomainEvent::LiveEvent { event, .. } = event {
            if event["sourceEventId"] == "archive" {
                assert_eq!(event["platform"], owner);
                assert_eq!(event["connectionId"], sessions[0].connection_id);
                assert_eq!(event["sessionId"], sessions[0].session_id);
                assert_eq!(event["creator"]["roomId"], "room-1");
                assert_eq!(event["data"]["isHistory"], true);
                found = true;
            }
        }
    }
    assert!(found);
    let viewer = core.points.viewer(&identity_key(owner, "user-1")).unwrap();
    assert_eq!(viewer["totalChats"], 1);
    assert_eq!(viewer["points"], 1.0);
    drop(core);
    let _ = std::fs::remove_dir_all(root);
}

#[cfg(feature = "persistence")]
#[tokio::test]
async fn identical_start_repairs_failed_analytics_once_without_replaying_connection() {
    let (core, root) = fixture(vec!["events.publish", "live.ingest"]);
    let owner = "acme.twitch";
    let mut domain = core.events.subscribe_domain();
    let database = rusqlite::Connection::open(core.db.analytics_path()).unwrap();
    database
        .execute_batch(
            "CREATE TRIGGER reject_start BEFORE INSERT ON live_sessions
         BEGIN SELECT RAISE(ABORT, 'fixture unavailable'); END;",
        )
        .unwrap();
    let start = || core.ingest_live_platform_batch(owner, batch(json!([session_start()])));
    assert_eq!(start().await.unwrap().rejected, 1);
    let original = core.live_platform_sessions().remove(0);
    assert_eq!(start().await.unwrap().rejected, 1);
    database.execute_batch("DROP TRIGGER reject_start").unwrap();
    let (left, right) = tokio::join!(start(), start());
    assert_eq!(left.unwrap().duplicates, 1);
    assert_eq!(right.unwrap().duplicates, 1);
    assert_eq!(start().await.unwrap().duplicates, 1);
    assert_eq!(
        core.live_platform_sessions()[0].session_id,
        original.session_id
    );
    let row: (i64, i64, Option<i64>) = database
        .query_row(
            "SELECT COUNT(*), started_at, ended_at FROM live_sessions WHERE room_id = 'room-1'",
            [],
            |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
        )
        .unwrap();
    assert_eq!(row, (1, (original.started_at / 1000) as i64, None));
    let mut connections = 0;
    while let Ok(event) = domain.try_recv() {
        if let crate::events::DomainEvent::LivePlatformEvent { event } = event {
            if matches!(event.payload, tiktools_live::LivePayload::Connected) {
                connections += 1;
            }
        }
    }
    assert_eq!(connections, 1);
    drop(database);
    drop(core);
    let _ = std::fs::remove_dir_all(root);
}

#[tokio::test]
async fn extended_plugin_ingress_requires_v2_session_capability_and_stable_source() {
    let (core, root) = fixture(vec!["live.ingest"]);
    let mut start = session_start();
    start["capabilities"] = json!({"questions": true});
    let event = |source: Value, kind: &str, data: Value| {
        json!({
            "kind": "event", "stream": "main",
            "event": {"sourceEventId": source, "payload": {"kind": kind, "data": data}}
        })
    };
    let question = |source| {
        event(
            source,
            "question",
            json!({
                "questionId": 1, "content": "offline question", "answerStatus": 0,
                "createTime": 0, "createFrom": 0, "answerFrom": 0
            }),
        )
    };
    assert!(core
        .ingest_live_platform_batch(
            "acme.twitch",
            batch(json!([start, question(json!("source-1"))]))
        )
        .await
        .is_err());
    assert!(core.live_platform_sessions().is_empty());
    let outcome = core
        .ingest_live_platform_batch(
            "acme.twitch",
            json!({
                "schemaVersion": 2,
                "messages": [start, question(Value::Null), question(json!(" ")),
                    event(json!("control"), "control", json!({
                        "action": 1, "kind": "stream_paused", "tips": "", "floatText": "",
                        "floatStyle": 0, "perceptionAudienceText": ""
                    })),
                    question(json!("source-1")), question(json!("source-1"))
                ]
            }),
        )
        .await
        .expect("extended plugin batch");
    assert_eq!(
        (outcome.accepted, outcome.rejected, outcome.duplicates),
        (2, 3, 1)
    );
    core.shutdown().await;
    let _ = std::fs::remove_dir_all(root);
}

#[test]
fn provider_gift_messages_stay_on_the_single_currency_event() {
    let mut event: LiveEnvelope = serde_json::from_value(json!({
        "schemaVersion":1,"platform":"test","connectionId":"c","sessionId":"s",
        "channel":{"id":"42","platform":"test","handle":"owner","roomId":"channel"},
        "user":{"id":"7","platform":"test","handle":"viewer","displayName":"Viewer"},
        "sourceEventId":"g1","occurredAt":1,"receivedAt":1,"isHistory":false,
        "payload":{"kind":"gift","id":"star","name":"Star","count":1,"unit":"credits","amount":"500"},
        "extensions":{"giftMessage":"Hello!"}
    })).unwrap();
    let row = project::ui_event(&event, "g1").unwrap();
    assert_eq!(row["i18nParams"]["comment"], "Hello!");
    assert_eq!(row["giftDetails"]["amount"], "500");
    assert_eq!(row["giftDetails"]["count"], 1);
    assert_eq!(
        project::automation_envelope(&event, "g1")["data"]["comment"],
        "Hello!"
    );
    event
        .extensions
        .insert("giftMessage".into(), json!("x".repeat(2049)));
    assert!(project::ui_event(&event, "g1").unwrap()["i18nParams"]
        .get("comment")
        .is_none());
}
