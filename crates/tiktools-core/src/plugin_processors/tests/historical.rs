//! Check a chat processor upgrade using either the built-in regression pair
//! or two local release files. The host never starts a guest executable.
use super::*;
use crate::control::test_support::temp_paths;
use signed::check_delivery;
use std::path::PathBuf;
use tiktools_contracts::event_catalog::legacy_live_trigger;
use tiktools_plugin_installer::SignatureStatus;

fn subscriptions(core: &AppCore, plugin: &str, topic: &str) -> Vec<String> {
    let rows = core.processor_list();
    assert!(!rows.is_empty());
    let mut ids = Vec::new();
    for row in rows {
        assert_eq!(row["pluginId"], plugin);
        assert_eq!(row["status"], "ready");
        assert_eq!(row["eventTypes"], json!([topic]));
        ids.push(row["processorId"].as_str().unwrap().to_owned());
    }
    ids.sort();
    ids
}

#[tokio::test]
async fn historical_live_processor_upgrade() {
    let paths = temp_paths("chat-processor-upgrade");
    let (core, key, calls) = signed::recording_host(&paths);
    let canonical = "live.chat";
    let legacy = legacy_live_trigger(canonical).unwrap();
    let fixture = |version, topic: &str| {
        signed::archive(
            &paths,
            &key,
            "acme.chat",
            version,
            &["events.enrich", "events.decide"],
            json!([
                {"id":"acme.chat.read","title":{"default":"Read"},"stage":"evidence","eventTypes":[topic]},
                {"id":"acme.chat.check","title":{"default":"Check"},"stage":"decision","eventTypes":[topic]}
            ]),
        )
    };
    let (old, new, signature) = match (
        std::env::var_os("TIKTOOLS_LEGACY_CHAT_PLUGIN"),
        std::env::var_os("TIKTOOLS_LIVE_CHAT_PLUGIN"),
    ) {
        (None, None) => (
            fixture("1.0.0", legacy),
            fixture("2.0.0", canonical),
            SignatureStatus::Verified,
        ),
        (Some(old), Some(new)) => (
            PathBuf::from(old),
            PathBuf::from(new),
            SignatureStatus::Unsigned,
        ),
        _ => panic!("provide both historical and replacement chat packages"),
    };

    let native = crate::live_platforms::TIKTOK_PROVIDER_ID;
    let foreign = "other.provider";
    let first = core.install_plugin(&old, false).unwrap().receipt;
    let id = &first.id;
    assert_eq!(first.signature.status, signature);
    let subscriptions_before = subscriptions(&core, id, legacy);
    let processors: Vec<_> = subscriptions_before.iter().map(String::as_str).collect();
    check_delivery(&core, &calls, foreign, &[]).await;
    check_delivery(&core, &calls, native, &processors).await;

    // Updating in place must replace the index, including all decision stages.
    let update = core.install_plugin(&new, true).unwrap();
    assert_eq!(update.previous_version.as_ref(), Some(&first.version));
    assert_eq!(update.receipt.id, *id);
    assert_eq!(update.receipt.signature.status, signature);
    assert!(
        semver::Version::parse(&update.receipt.version).unwrap()
            > semver::Version::parse(&first.version).unwrap()
    );
    assert_eq!(subscriptions(&core, id, canonical), processors);
    check_delivery(&core, &calls, foreign, &processors).await;
    check_delivery(&core, &calls, native, &processors).await;

    core.plugin_uninstall(id, false).unwrap();
    assert!(core.processor_list().is_empty());
    check_delivery(&core, &calls, native, &[]).await;
    check_delivery(&core, &calls, foreign, &[]).await;
    let restored = core.install_plugin(&old, false).unwrap().receipt;
    assert_eq!(restored.version, first.version);
    assert_eq!(subscriptions(&core, id, legacy), processors);
    check_delivery(&core, &calls, foreign, &[]).await;
    check_delivery(&core, &calls, native, &processors).await;
    core.shutdown().await;
    drop(core);
    std::fs::remove_dir_all(paths.root).unwrap();
}
