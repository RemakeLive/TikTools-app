//! The host tests consume these same projections without importing a protobuf decoder.
use std::{collections::HashMap, path::Path};

#[test]
fn provider_projection_matches_host_fixtures() {
    let root = Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures");
    for (name, method) in [
        ("gift", "WebcastGiftMessage"),
        ("chat-inline-emote", "WebcastChatMessage"),
        ("emote-chat", "WebcastEmoteChatMessage"),
        ("deep-gift", "WebcastGiftMessage"),
    ] {
        let event = if name == "deep-gift" {
            let bytes = std::fs::read(root.join("deep-gift.batch.pb")).unwrap();
            let mut events =
                tiktools_tiktok::events::decode_batch(&bytes, &mut HashMap::new()).unwrap();
            assert_eq!(events.len(), 1);
            let event = events.pop().unwrap();
            assert_eq!(event.method(), method);
            assert_eq!(event.msg_id(), 9007199254740994);
            assert!(!event.is_history());
            event.base
        } else {
            let bytes = std::fs::read(root.join(format!("live/{name}.pb"))).unwrap();
            ttl_live_events::decode_event(method, &bytes)
        };
        // Pin the complete v1 host projection. Signer-only fields introduced
        // by a newer upstream checkout do not belong to that contract.
        use tiktools_provider_sdk::api::events::CanonicalLiveEvent;
        let actual: CanonicalLiveEvent =
            serde_json::from_value(serde_json::to_value(event).unwrap()).unwrap();
        let path = root.join(format!("live/{name}.json"));
        let expected: CanonicalLiveEvent =
            serde_json::from_slice(&std::fs::read(path).unwrap()).unwrap();
        assert_eq!(actual, expected, "{name}");
    }
}

#[tokio::test]
async fn child_reports_typed_failure_before_network_lookup() {
    use std::io::Write;
    use std::process::{Command, Stdio};
    use tiktools_provider_sdk::{
        api::{frame, ProviderError},
        Frame, Request,
    };

    let mut child = Command::new(env!("CARGO_BIN_EXE_tiktools-provider-tiktok"))
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .spawn()
        .unwrap();
    let mut bytes = Vec::new();
    frame::write(&mut bytes, &Request::Lookup { creator: "".into() })
        .await
        .unwrap();
    child.stdin.take().unwrap().write_all(&bytes).unwrap();
    let result = child.wait_with_output().unwrap();
    assert!(result.status.success());
    let mut wire = result.stdout.as_slice();
    assert!(
        matches!(frame::read::<Frame>(&mut wire).await.unwrap(),Frame::Hello{id,protocol:frame::PROTOCOL} if id=="org.remakelive.tiktok")
    );
    assert!(matches!(
        frame::read::<Frame>(&mut wire).await.unwrap(),
        Frame::Failure {
            error: ProviderError::InvalidCreator
        }
    ));
    assert!(wire.is_empty());
}
