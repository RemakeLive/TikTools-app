//! Check a chat processor upgrade using either the built-in regression pair
//! or two local release files. The host never starts a guest executable.
use super::*;
use crate::control::test_support::temp_paths;
use crate::paths::AppPaths;
use crate::plugin_packages::CoreActivation;
use crate::tests::v1;
use signed::check_delivery;
use std::path::PathBuf;
use std::time::{SystemTime, UNIX_EPOCH};
use tiktools_plugin_installer::{
    CommitOptions, Consent, InstallError, InstallErrorCode, NoopReporter, PackageOrigin,
    PreparedPackage, SignaturePolicy, SignatureStatus,
};
use tiktools_plugin_package::{
    sign_archive, KeyRole, KeysDocument, SigningKey, TrustStore, TrustedKey,
};

const CHAT: &str = "live.chat";

// Trust only the independently supplied publisher. The two package manifests
// cannot add keys, expand the publisher's scopes or opt out of verification.
fn review_pair(
    core: &AppCore,
    old: &Path,
    new: &Path,
    publisher_keys: Option<&Path>,
) -> Result<[PreparedPackage; 2], InstallError> {
    let installer = &core.plugin_packages()?.installer;
    let mut trust = TrustStore::new();
    let (policy, expected) = if let Some(path) = publisher_keys {
        let document = KeysDocument::parse(&std::fs::read(path).map_err(InstallError::io)?)?;
        let now = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_secs();
        if document.is_expired(now)
            || document.keys.len() != 1
            || document.keys[0].role != KeyRole::Publisher
        {
            return Err(InstallError::new(
                InstallErrorCode::UntrustedPublisher,
                "expected one trusted publisher in a current public keys document",
            ));
        }
        trust.extend_delegations(&document, "explicit publisher");
        (SignaturePolicy::Require, SignatureStatus::Verified)
    } else {
        (SignaturePolicy::AllowWithConsent, SignatureStatus::Unsigned)
    };
    *installer.trust().write().unwrap() = trust;
    let old = installer.prepare(old, PackageOrigin::File, policy)?;
    let new = installer.prepare(new, PackageOrigin::File, policy)?;
    if old.signature.status != expected
        || old.signature != new.signature
        || old.manifest.id != new.manifest.id
        || old.manifest.runtime != tiktools_plugin_api::PluginRuntimeKind::Process
        || new.manifest.runtime != tiktools_plugin_api::PluginRuntimeKind::Process
    {
        return Err(InstallError::new(
            InstallErrorCode::InvalidPackage,
            "expected two versions of one process plugin with the same publisher and signature policy",
        ));
    }
    Ok([old, new])
}

fn subscriptions(core: &AppCore, plugin: &str, topic: &str, status: &str) -> Vec<String> {
    let rows = core.processor_list();
    assert!(!rows.is_empty());
    let mut ids = Vec::new();
    for row in rows {
        assert_eq!(row["pluginId"], plugin);
        assert_eq!(row["status"], status);
        assert_eq!(row["eventTypes"], json!([topic]));
        ids.push(row["processorId"].as_str().unwrap().to_owned());
    }
    ids.sort();
    ids
}

fn fixture_publisher(paths: &AppPaths) -> (SigningKey, PathBuf) {
    let key = signed::fixture_signer();
    let pin = paths.root.join("publisher-keys.json");
    let document = KeysDocument::new(vec![
        TrustedKey::new(key.public_key(), KeyRole::Publisher).publisher("acme")
    ]);
    std::fs::write(&pin, document.to_bytes()).unwrap();
    (key, pin)
}

fn fixture(paths: &AppPaths, version: &str, topic: &str) -> PathBuf {
    signed::unsigned_archive(
        paths,
        "acme.chat",
        version,
        &["events.enrich", "events.decide"],
        json!([
            {"id":"acme.chat.read","title":{"default":"Read"},"stage":"evidence","eventTypes":[topic]},
            {"id":"acme.chat.check","title":{"default":"Check"},"stage":"decision","eventTypes":[topic]}
        ]),
    )
}

async fn no_retired_delivery(core: &Arc<AppCore>, calls: &signed::Calls) {
    let mut event = chat_event();
    event["type"] = json!(v1::CHAT);
    event["platform"] = json!(crate::live_platforms::TIKTOK_PROVIDER_ID);
    core.enrich_automation_event(AutomationEvent::owner(event))
        .await
        .unwrap();
    assert!(calls.lock().unwrap().is_empty());
}

#[tokio::test]
async fn historical_live_processor_upgrade_rejects_unsigned_or_foreign_packages_with_a_pin() {
    let paths = temp_paths("chat-processor-pin");
    let (core, calls) = signed::recording_host_without_fixture(&paths);
    let (key, pin) = fixture_publisher(&paths);
    let old = fixture(&paths, "1.0.0", v1::CHAT);
    let new = fixture(&paths, "2.0.0", CHAT);
    let error = || review_pair(&core, &old, &new, Some(&pin)).unwrap_err().code;

    // The opt-in unsigned path remains independent from the pinned review.
    review_pair(&core, &old, &new, None).unwrap();
    assert_eq!(error(), InstallErrorCode::SignatureRequired);
    sign_archive(&old, &key).unwrap();
    assert_eq!(error(), InstallErrorCode::SignatureRequired);

    // Even the same publisher name and key ID cannot authorize a different key.
    let other = signed::fixture_signer();
    sign_archive(&new, &other).unwrap();
    assert_eq!(error(), InstallErrorCode::SignatureInvalid);
    assert!(review_pair(&core, &old, &new, None).is_err());

    // The right key cannot authorize another publisher's namespace.
    let wrong_publisher =
        KeysDocument::new(vec![
            TrustedKey::new(key.public_key(), KeyRole::Publisher).publisher("elsewhere")
        ]);
    std::fs::write(&pin, wrong_publisher.to_bytes()).unwrap();
    assert_eq!(error(), InstallErrorCode::UntrustedPublisher);
    assert!(core.processor_list().is_empty());
    assert!(calls.lock().unwrap().is_empty());
    core.shutdown().await;
    drop(core);
    std::fs::remove_dir_all(paths.root).unwrap();
}

#[tokio::test]
async fn historical_live_processor_upgrade() {
    let paths = temp_paths("chat-processor-upgrade");
    let (core, calls) = signed::recording_host_without_fixture(&paths);
    let legacy = v1::CHAT;
    let (old, new, keys) = match (
        std::env::var_os("TIKTOOLS_LEGACY_CHAT_PLUGIN"),
        std::env::var_os("TIKTOOLS_LIVE_CHAT_PLUGIN"),
        std::env::var_os("TIKTOOLS_CHAT_PUBLISHER_KEYS"),
    ) {
        (None, None, None) => {
            let (key, pin) = fixture_publisher(&paths);
            let old = fixture(&paths, "1.0.0", legacy);
            let new = fixture(&paths, "2.0.0", CHAT);
            sign_archive(&old, &key).unwrap();
            sign_archive(&new, &key).unwrap();
            (old, new, Some(pin))
        }
        (Some(old), Some(new), keys) => (
            PathBuf::from(old),
            PathBuf::from(new),
            keys.map(PathBuf::from),
        ),
        _ => panic!("provide both historical and replacement chat packages"),
    };
    let [old, new] = review_pair(&core, &old, &new, keys.as_deref()).unwrap();
    // Commit the installer's immutable reviewed copies, including on reinstall.
    // Reopening a supplied path here could install different bytes.
    let install = |package: &PreparedPackage, replace_existing| {
        let activation = CoreActivation::new(&core);
        let outcome = core
            .plugin_packages()
            .unwrap()
            .installer
            .commit(
                package,
                &CommitOptions {
                    consent: Consent::Implicit { replace_existing },
                    policy: None,
                },
                &activation,
                &NoopReporter,
            )
            .unwrap();
        core.rebuild_processor_index();
        activation.finish().unwrap();
        assert_eq!(outcome.receipt.signature, package.signature);
        outcome
    };

    let native = crate::live_platforms::TIKTOK_PROVIDER_ID;
    let foreign = "other.provider";
    let first = install(&old, false).receipt;
    let id = &first.id;
    let subscriptions_before = subscriptions(&core, id, legacy, "unavailable");
    let processors: Vec<_> = subscriptions_before.iter().map(String::as_str).collect();
    no_retired_delivery(&core, &calls).await;
    check_delivery(&core, &calls, foreign, &[]).await;
    check_delivery(&core, &calls, native, &[]).await;

    // Updating in place must replace the index, including all decision stages.
    let update = install(&new, true);
    assert_eq!(update.previous_version.as_ref(), Some(&first.version));
    assert_eq!(update.receipt.id, *id);
    assert!(
        semver::Version::parse(&update.receipt.version).unwrap()
            > semver::Version::parse(&first.version).unwrap()
    );
    assert_eq!(subscriptions(&core, id, CHAT, "ready"), processors);
    no_retired_delivery(&core, &calls).await;
    check_delivery(&core, &calls, foreign, &processors).await;
    check_delivery(&core, &calls, native, &processors).await;

    core.plugin_uninstall(id, false).unwrap();
    assert!(core.processor_list().is_empty());
    check_delivery(&core, &calls, native, &[]).await;
    check_delivery(&core, &calls, foreign, &[]).await;
    let restored = install(&old, false).receipt;
    assert_eq!(restored.version, first.version);
    assert_eq!(subscriptions(&core, id, legacy, "unavailable"), processors);
    no_retired_delivery(&core, &calls).await;
    check_delivery(&core, &calls, foreign, &[]).await;
    check_delivery(&core, &calls, native, &[]).await;
    core.shutdown().await;
    drop(core);
    std::fs::remove_dir_all(paths.root).unwrap();
}
