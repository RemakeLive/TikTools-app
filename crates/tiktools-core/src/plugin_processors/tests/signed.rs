use super::*;
use crate::control::test_support::{temp_paths, Emitter};
use crate::paths::AppPaths;
use crate::tests::v1;
use crate::NoopMediaHost;
use tiktools_plugin_installer::SignatureStatus;
use tiktools_plugin_package::{
    pack, sign_archive, KeyId, KeyRole, PackRequest, SigningKey, TrustedKey,
};

// Only the guest execution is simulated. The package and installer
// exercise the production signing, trust and activation paths.
fn process_host(paths: &AppPaths, handler: Handler) -> Arc<AppCore> {
    let mut core = AppCore::with_paths(Arc::new(Emitter), Arc::new(NoopMediaHost), paths.clone());
    let mut runtimes = RuntimeRegistry::default();
    runtimes.register(Arc::new(FakeRuntime {
        kind: tiktools_plugin_api::PluginRuntimeKind::Process,
        handler,
    }));
    core.plugins = Arc::new(PluginManager::with_runtimes_for_host(
        vec![PluginRoot {
            path: paths.plugins.clone(),
            source: PluginSource::User,
        }],
        runtimes,
        crate::initialization::plugin_host_version(),
    ));
    Arc::new(core)
}

pub(super) fn fixture_signer() -> SigningKey {
    SigningKey::generate(
        KeyId::parse("fixture-processor").unwrap(),
        Some("acme".into()),
    )
    .unwrap()
}

fn trust_fixture(core: &AppCore) -> SigningKey {
    let key = fixture_signer();
    let installer = &core.plugin_packages().unwrap().installer;
    installer.trust().write().unwrap().insert(
        TrustedKey::new(key.public_key(), KeyRole::Publisher).publisher("acme"),
        "synthetic fixture",
    );
    key
}

pub(super) fn host(paths: &AppPaths, handler: Handler) -> (Arc<AppCore>, SigningKey) {
    let core = process_host(paths, handler);
    let key = trust_fixture(&core);
    (core, key)
}

pub(super) type Calls = Arc<Mutex<Vec<(String, Value, Value)>>>;

pub(super) fn recording_host(paths: &AppPaths) -> (Arc<AppCore>, SigningKey, Calls) {
    let (core, calls) = recording_host_without_fixture(paths);
    let key = trust_fixture(&core);
    (core, key, calls)
}

pub(super) fn recording_host_without_fixture(paths: &AppPaths) -> (Arc<AppCore>, Calls) {
    let calls = Calls::default();
    let received = Arc::clone(&calls);
    let core = process_host(
        paths,
        scripted(move |bytes| {
            let call: tiktools_plugin_sdk::PluginCall = serde_json::from_slice(bytes).unwrap();
            if let tiktools_plugin_sdk::PluginCall::Enrich { request } = call {
                received.lock().unwrap().push((
                    request.processor_id,
                    request.event["type"].clone(),
                    request.event["platform"].clone(),
                ));
            }
            Ok(enrich_response(json!({}), json!({})))
        }),
    );
    (core, calls)
}

pub(super) async fn check_delivery(
    core: &Arc<AppCore>,
    calls: &Calls,
    platform: &str,
    ids: &[&str],
) {
    let mut event = chat_event();
    event["platform"] = json!(platform);
    core.enrich_automation_event(AutomationEvent::owner(event))
        .await
        .unwrap();
    let mut delivered = Vec::new();
    for (processor, topic, provider) in calls.lock().unwrap().drain(..) {
        assert_eq!(topic, "live.chat");
        assert_eq!(provider, platform);
        delivered.push(processor);
    }
    delivered.sort();
    assert_eq!(delivered, ids, "unexpected delivery for {platform}");
}

pub(super) fn archive(
    paths: &AppPaths,
    key: &SigningKey,
    id: &str,
    version: &str,
    capabilities: &[&str],
    processors: Value,
) -> std::path::PathBuf {
    let output = unsigned_archive(paths, id, version, capabilities, processors);
    sign_archive(&output, key).unwrap();
    output
}

pub(super) fn unsigned_archive(
    paths: &AppPaths,
    id: &str,
    version: &str,
    capabilities: &[&str],
    processors: Value,
) -> std::path::PathBuf {
    let root = paths.root.join(id).join(version);
    std::fs::create_dir_all(&root).unwrap();
    let manifest = root.join("plugin.json");
    let entry = root.join("entry.bin");
    let output = root.join("fixture.plugin");
    let mut raw = processor_manifest(id, capabilities, processors);
    raw["schemaVersion"] = json!(3);
    raw["version"] = json!(version);
    raw["engines"] = json!({
        "tiktools": format!("={}", crate::initialization::plugin_host_version())
    });
    std::fs::write(&manifest, serde_json::to_vec(&raw).unwrap()).unwrap();
    std::fs::write(&entry, b"synthetic runtime owned by the test").unwrap();
    pack(&PackRequest {
        manifest,
        entry: Some(entry),
        output: output.clone(),
        target: None,
        runtime_files: Vec::new(),
    })
    .unwrap();
    output
}

const ID: &str = "acme.chat";
const PROCESSOR: &str = "acme.chat.review";

async fn assert_delivery(core: &Arc<AppCore>, platform: &str, expected: bool) {
    let mut event = chat_event();
    event["platform"] = json!(platform);
    let result = core
        .enrich_automation_event(AutomationEvent::owner(event))
        .await
        .unwrap();
    let actor = result.payload().pointer("/intel/decisions/0/decider/id");
    assert_eq!(
        actor,
        expected.then_some(&json!(format!("{ID}/{PROCESSOR}")))
    );
}

#[tokio::test]
async fn signed_live_subscriptions_follow_the_installed_version_and_activation() {
    let paths = temp_paths("signed-live-processor");
    let old = v1::CHAT;
    let calls = Arc::new(AtomicU64::new(0));
    let recorded = Arc::clone(&calls);
    let (core, key) = host(
        &paths,
        scripted(move |bytes| {
            let call: tiktools_plugin_sdk::PluginCall = serde_json::from_slice(bytes).unwrap();
            let request = call.into_enrich().unwrap();
            assert_eq!(request.processor_id, PROCESSOR);
            assert_eq!(request.event["type"], "live.chat");
            recorded.fetch_add(1, Ordering::Relaxed);
            Ok(decision_enrich_response(
                decision_payload(&["feed"], "review"),
                json!({}),
            ))
        }),
    );
    let archive = |version, topics: &[&str]| {
        archive(
            &paths,
            &key,
            ID,
            version,
            &["events.decide"],
            json!([{
                "id": PROCESSOR, "stage": "decision",
                "title": {"default": "Review chat"}, "eventTypes": topics,
            }]),
        )
    };
    let first = archive("1.0.0", &[old]);
    let second = archive("2.0.0", &[old, "live.chat"]);
    let install = core.install_plugin(&first, false).unwrap();
    assert_eq!(install.receipt.signature.status, SignatureStatus::Verified);
    assert_eq!(core.processor_list()[0]["eventTypes"], json!([old]));
    assert_eq!(core.processor_list()[0]["status"], "unavailable");
    assert_delivery(&core, crate::live_platforms::TIKTOK_PROVIDER_ID, false).await;
    assert_delivery(&core, "other", false).await;
    let probe = core
        .processor_test(
            ID,
            PROCESSOR,
            json!({"type":"live.chat","platform":"other"}),
        )
        .await
        .unwrap();
    assert!(!probe.ok);
    assert!(
        !core
            .processor_test(ID, PROCESSOR, json!({}))
            .await
            .unwrap()
            .ok
    );
    assert_eq!(calls.load(Ordering::Relaxed), 0);

    // Canonical opt-in admits both providers once, even when the old
    // subscription is still present. The signed declaration stays intact.
    let update = core.install_plugin(&second, true).unwrap();
    assert_eq!(update.receipt.signature.status, SignatureStatus::Verified);
    assert_eq!(
        core.processor_list()[0]["eventTypes"],
        json!([old, "live.chat"])
    );
    assert_delivery(&core, crate::live_platforms::TIKTOK_PROVIDER_ID, true).await;
    let oversized = json!({"text": "a".repeat(MAX_PROCESSOR_EVENT_BYTES)});
    let oversized = core.processor_test(ID, PROCESSOR, oversized).await.unwrap();
    assert_eq!(
        oversized.error,
        Some(ProcessorError::InputTooLarge.to_string())
    );
    assert_eq!(calls.load(Ordering::Relaxed), 1);

    core.plugin_set_enabled(ID, false).unwrap();
    assert_eq!(core.processor_list()[0]["status"], "disabled");
    assert_delivery(&core, crate::live_platforms::TIKTOK_PROVIDER_ID, false).await;
    let disabled = core.processor_test(ID, PROCESSOR, json!({})).await.unwrap();
    assert!(!disabled.ok);
    core.plugin_set_enabled(ID, true).unwrap();
    let entry = &core.processor_list()[0];
    assert_eq!(entry["status"], "ready");
    assert_eq!(entry["metrics"]["calls"], 1);
    assert!(
        core.processor_test(ID, PROCESSOR, json!({}))
            .await
            .unwrap()
            .ok
    );
    assert_eq!(calls.load(Ordering::Relaxed), 2);

    assert_delivery(&core, crate::live_platforms::TIKTOK_PROVIDER_ID, true).await;
    assert_delivery(&core, "other", true).await;
    assert_eq!(calls.load(Ordering::Relaxed), 4);

    core.plugin_uninstall(ID, false).unwrap();
    assert!(core.processor_list().is_empty());
    assert_delivery(&core, crate::live_platforms::TIKTOK_PROVIDER_ID, false).await;
    let restored = core.install_plugin(&first, false).unwrap();
    assert_eq!(restored.receipt.signature.status, SignatureStatus::Verified);
    assert_delivery(&core, "other", false).await;
    assert_delivery(&core, crate::live_platforms::TIKTOK_PROVIDER_ID, false).await;
    assert_eq!(calls.load(Ordering::Relaxed), 4);
    core.shutdown().await;
    drop(core);
    std::fs::remove_dir_all(paths.root).unwrap();
}
