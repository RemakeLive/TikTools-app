use super::*;
use crate::AppCore;
use serde_json::Value;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Arc;
use tiktools_plugin_loader::{PluginManager, PluginRoot, PluginSource};

struct NullEmitter;

impl crate::HostEmitter for NullEmitter {
    fn emit(&self, _message: crate::HostMessage) {}
}

static COUNTER: AtomicU64 = AtomicU64::new(0);

fn temp_root(label: &str) -> std::path::PathBuf {
    std::env::temp_dir().join(format!(
        "tiktools-widgets-test-{label}-{}-{}",
        std::process::id(),
        COUNTER.fetch_add(1, Ordering::SeqCst)
    ))
}

fn gateway_manifest() -> String {
    r#"{"schemaVersion": 3, "id": "tiktools.event-gateway", "name": "Event Gateway", "version": "1.0.0", "runtime": "declarative", "capabilities": [], "permissions": []}"#.to_owned()
}

/// AppCore with a discovered (but never running) gateway plugin and a
/// temp-rooted capability broker. The caller writes settings files
/// under `<root>/tiktools.event-gateway/settings.json`.
fn core_with_gateway() -> (AppCore, std::path::PathBuf) {
    let root = gateway_root();
    let manager = PluginManager::new(vec![PluginRoot {
        path: root.join("packages"),
        source: PluginSource::Development,
    }]);
    manager.scan().expect("test scan");
    assert!(manager.get(GATEWAY_PLUGIN_ID).is_some());
    let mut core = AppCore::new(Arc::new(NullEmitter));
    core.plugins = Arc::new(manager);
    core.capabilities = Arc::new(crate::services::CapabilityBroker::new(root.join("data")));
    (core, root)
}

fn gateway_root() -> std::path::PathBuf {
    let root = temp_root("core");
    let package = root.join("packages").join("gateway");
    std::fs::create_dir_all(&package).expect("test plugin dir");
    std::fs::write(package.join("plugin.json"), gateway_manifest()).expect("manifest");
    root
}

fn write_settings(root: &std::path::Path, values: &Value) {
    let dir = root.join("data").join(GATEWAY_PLUGIN_ID);
    std::fs::create_dir_all(&dir).expect("settings dir");
    std::fs::write(
        dir.join("settings.json"),
        serde_json::to_vec(values).unwrap(),
    )
    .expect("settings file");
}

#[test]
fn state_resolution_covers_every_widgets_tab_state() {
    use WidgetsState::*;
    // (installed, enabled, available, running, credential, probe) -> state.
    assert_eq!(
        AppCore::resolve_widgets_state(false, true, true, true, true, true, None),
        Missing
    );
    // Present in the catalog but install-flagged off reads as missing.
    assert_eq!(
        AppCore::resolve_widgets_state(true, false, true, true, false, false, None),
        Missing
    );
    assert_eq!(
        AppCore::resolve_widgets_state(true, true, false, true, false, false, None),
        Disabled
    );
    assert_eq!(
        AppCore::resolve_widgets_state(true, true, true, false, false, false, None),
        Disabled
    );
    assert_eq!(
        AppCore::resolve_widgets_state(true, true, true, true, false, false, None),
        Stopped
    );
    // A running gateway without a stored credential cannot mint URLs.
    assert_eq!(
        AppCore::resolve_widgets_state(true, true, true, true, true, false, None),
        CredentialUnavailable
    );
    assert_eq!(
        AppCore::resolve_widgets_state(
            true,
            true,
            true,
            true,
            true,
            true,
            Some(ProbeOutcome::NotListening)
        ),
        Starting
    );
    assert_eq!(
        AppCore::resolve_widgets_state(
            true,
            true,
            true,
            true,
            true,
            true,
            Some(ProbeOutcome::BadGateway)
        ),
        Unreachable
    );
    assert_eq!(
        AppCore::resolve_widgets_state(
            true,
            true,
            true,
            true,
            true,
            true,
            Some(ProbeOutcome::AssetsMissing)
        ),
        AssetsMissing
    );
    assert_eq!(
        AppCore::resolve_widgets_state(
            true,
            true,
            true,
            true,
            true,
            true,
            Some(ProbeOutcome::Ready)
        ),
        Ready
    );
}

#[test]
fn widget_credential_rejects_placeholders_and_blanks() {
    let (core, root) = core_with_gateway();
    for (values, expected) in [
        (serde_json::json!({}), None),
        (serde_json::json!({"widgetToken": ""}), None),
        (serde_json::json!({"widgetToken": "   "}), None),
        // The redaction placeholder is never a valid credential, even
        // if it somehow ends up stored.
        (
            serde_json::json!({"widgetToken": SECRET_SETTING_PLACEHOLDER}),
            None,
        ),
        (serde_json::json!({"widgetToken": "x".repeat(4097)}), None),
        (
            serde_json::json!({"widgetToken": "  ttw_widget  "}),
            Some("ttw_widget".to_owned()),
        ),
    ] {
        assert_eq!(core.gateway_widget_credential(&values), expected);
    }
    assert_eq!(
        core.gateway_port(&serde_json::json!({})),
        GATEWAY_DEFAULT_PORT
    );
    assert_eq!(
        core.gateway_port(&serde_json::json!({"port": 19999})),
        19999
    );
    assert_eq!(
        core.gateway_port(&serde_json::json!({"port": 0})),
        GATEWAY_DEFAULT_PORT
    );
    assert_eq!(
        core.gateway_port(&serde_json::json!({"port": "bad"})),
        GATEWAY_DEFAULT_PORT
    );
    std::fs::remove_dir_all(&root).ok();
}

pub(super) fn document_core() -> (AppCore, std::path::PathBuf) {
    use crate::control::test_support::paths_with_dirs;
    use tiktools_toolchain_contract::TOOLCHAIN_PLUGIN_ID;

    static COMPILER: std::sync::OnceLock<std::path::PathBuf> = std::sync::OnceLock::new();
    let binary = COMPILER.get_or_init(|| {
        if let Some(path) = std::env::var_os("TIKTOOLS_TOOLCHAIN_BIN") {
            return std::path::PathBuf::from(path)
                .canonicalize()
                .expect("TIKTOOLS_TOOLCHAIN_BIN");
        }
        let output = std::process::Command::new("bun")
            .current_dir(concat!(env!("CARGO_MANIFEST_DIR"), "/../.."))
            .args(["scripts/build/install-tools.ts", "--toolchain-path"])
            .output()
            .expect("resolve pinned widget compiler with Bun");
        assert!(
            output.status.success(),
            "{}",
            String::from_utf8_lossy(&output.stderr)
        );
        String::from_utf8(output.stdout).unwrap().trim().into()
    });
    let root = gateway_root();
    let paths = paths_with_dirs(&root, "plugins", "packages");
    let mut core = AppCore::with_paths(
        Arc::new(NullEmitter),
        Arc::new(crate::NoopMediaHost),
        paths.clone(),
    );
    let integrated = crate::initialization::stage_toolchain_binary(&paths, binary.clone())
        .expect("stage compiler");
    let manager = PluginManager::new(vec![
        PluginRoot {
            path: paths.builtin_plugins,
            source: PluginSource::Development,
        },
        PluginRoot {
            path: integrated,
            source: PluginSource::Builtin,
        },
    ]);
    manager.scan().expect("scan plugins");
    assert!(manager.get(TOOLCHAIN_PLUGIN_ID).is_some());
    core.plugins = Arc::new(manager);
    (core, root)
}

pub(super) fn close_documents(core: AppCore, root: std::path::PathBuf) {
    core.plugins
        .stop(tiktools_toolchain_contract::TOOLCHAIN_PLUGIN_ID)
        .unwrap();
    drop(core);
    std::fs::remove_dir_all(root).unwrap();
}

#[test]
fn documents_list_preserves_index_order_across_key_batches() {
    let root = gateway_root();
    let paths = crate::control::test_support::paths_with_dirs(&root, "plugins", "packages");
    let core = AppCore::with_paths(Arc::new(NullEmitter), Arc::new(crate::NoopMediaHost), paths);
    let ids: Vec<_> = (0..257).rev().map(|index| format!("doc-{index}")).collect();
    core.app_state_set(
        "widgets.documents.index",
        &serde_json::to_string(&ids).unwrap(),
    )
    .unwrap();
    core.app_state_set("unrelated.state", &"x".repeat(65536))
        .unwrap();
    for id in [&ids[0], &ids[1], &ids[256]] {
        let document = WidgetDocument {
            id: id.clone(),
            title: id.clone(),
            behavior: serde_json::json!({"type": "ranking", "rankingId": id}),
            template: String::new(),
            css: String::new(),
            updated_at: 1,
        };
        core.app_state_set(
            &format!("widgets.document.{id}"),
            &serde_json::to_string(&document).unwrap(),
        )
        .unwrap();
    }
    let summaries = core.widgets_documents_list().unwrap();
    let listed: Vec<_> = summaries
        .iter()
        .map(|summary| summary.id.as_str())
        .collect();
    assert_eq!(
        listed,
        [ids[0].as_str(), ids[1].as_str(), ids[256].as_str()]
    );
    let ensured = core
        .widgets_documents_ensure("ranking", &ids[256], None)
        .unwrap();
    assert_eq!(ensured.id, ids[256]);
    drop(core);
    std::fs::remove_dir_all(root).unwrap();
}

#[test]
fn documents_seed_defaults_and_round_trip_locally() {
    let (core, root) = document_core();
    std::fs::create_dir_all(root.join("packages/gateway/dist/widgets/cloud-overlay"))
        .expect("served dir");
    let summaries = core.widgets_documents_list().unwrap();
    assert_eq!(summaries.len(), 8);
    for summary in &summaries {
        assert!(root
            .join("packages/gateway/dist/widgets/cloud-overlay/documents")
            .join(format!("{}.js", summary.id))
            .is_file());
    }
    assert!(summaries
        .iter()
        .any(|doc| doc.id == "default-gift" && doc.behavior_type == "gift-combo"));

    let saved = core
        .widgets_documents_save(
            None,
            "My gift alert",
            &serde_json::json!({"type": "gift-combo", "visibleMs": 3000, "comboTimeoutMs": 5000, "minDiamonds": 1}),
            "<template><p>{{ name }} x{{ count }}</p></template>",
        )
        .unwrap();
    assert!(saved.diagnostics.is_empty(), "{:?}", saved.diagnostics);
    let loaded = core.widgets_documents_get(&saved.id).unwrap();
    assert_eq!(loaded.title, "My gift alert");
    assert!(loaded.template.contains("{{ count }}"));

    // Invalid templates still save as drafts but report diagnostics.
    let broken = core
        .widgets_documents_save(
            Some(&saved.id),
            "My gift alert",
            &serde_json::json!({"type": "gift-combo", "visibleMs": 3000, "comboTimeoutMs": 5000, "minDiamonds": 1}),
            "<template><p v-html=\"name\"></p></template>",
        )
        .unwrap();
    assert!(!broken.diagnostics.is_empty());

    // Scripted templates save cleanly and are flagged in summaries.
    let scripted = core
        .widgets_documents_save(
            Some(&saved.id),
            "My gift alert",
            &serde_json::json!({"type": "gift-combo", "visibleMs": 3000, "comboTimeoutMs": 5000, "minDiamonds": 1}),
            "<script setup lang=\"ts\">const label: string = 'hi';</script><template><p>{{ label }}</p></template>",
        )
        .unwrap();
    assert!(
        scripted.diagnostics.is_empty(),
        "{:?}",
        scripted.diagnostics
    );
    let summaries = core.widgets_documents_list().unwrap();
    let mine = summaries
        .iter()
        .find(|doc| doc.id == saved.id)
        .expect("saved document listed");
    assert!(mine.has_script);

    core.widgets_documents_delete(&saved.id).unwrap();
    assert!(core.widgets_documents_get(&saved.id).is_err());
    close_documents(core, root);
}

#[test]
fn missing_artifacts_are_rewritten_on_list() {
    let (core, root) = document_core();
    let served = root.join("packages/gateway/dist/widgets/cloud-overlay");
    std::fs::create_dir_all(&served).expect("served dir");
    let saved = core
        .widgets_documents_save(
            None,
            "Probe",
            &serde_json::json!({"type": "alert", "event": "follow", "visibleMs": 4000}),
            "<template><p>{{ name }}</p></template>",
        )
        .unwrap();
    assert!(saved.diagnostics.is_empty(), "{:?}", saved.diagnostics);
    for extension in ["css", "json", "js"] {
        let artifact = served
            .join("documents")
            .join(format!("{}.{extension}", saved.id));
        assert!(artifact.is_file());
        std::fs::remove_file(&artifact).unwrap();
        core.widgets_documents_list().unwrap();
        assert!(artifact.is_file(), "listing rewrites missing {extension}");
    }
    close_documents(core, root);
}

#[test]
fn reveal_setup_reuses_only_the_requested_competition() {
    let (core, root) = document_core();
    std::fs::create_dir_all(root.join("packages/gateway/dist/widgets/cloud-overlay")).unwrap();
    let ensure = |id| {
        core.widgets_documents_ensure("reveal", "board", id)
            .unwrap()
    };
    let generic = ensure(None);
    let first = ensure(Some("first"));
    let second = ensure(Some("second"));
    assert_ne!(generic.id, first.id);
    assert_ne!(first.id, second.id);
    assert_eq!(first.behavior["competitionId"], "first");
    assert_eq!(second.behavior["competitionId"], "second");
    assert_eq!(ensure(Some("first")).id, first.id);
    assert_eq!(ensure(None).id, generic.id);
    assert!(core
        .widgets_documents_ensure("ranking", "board", Some("first"))
        .is_err());
    close_documents(core, root);
}

#[test]
fn copy_document_url_needs_no_credential_but_a_served_assets_dir() {
    let (core, root) = document_core();
    assert!(core.widgets_copy_document_url("missing").is_err());
    assert!(core.widgets_copy_document_url("../evil").is_err());
    let summaries = core.widgets_documents_list().unwrap();
    // No credential is required (same-origin pages authenticate by
    // Origin), but without a served assets directory there is nowhere
    // for the runtime to load the document from: unavailable, never a
    // placeholder URL.
    write_settings(&root, &serde_json::json!({"port": 17452}));
    let error = core
        .widgets_copy_document_url(&summaries[0].id)
        .unwrap_err();
    assert!(error.to_string().contains("assets directory"), "{error}");
    assert!(!error.to_string().contains(SECRET_SETTING_PLACEHOLDER));
    close_documents(core, root);
}

#[test]
fn status_reports_lifecycle_states_without_a_process() {
    let (core, root) = core_with_gateway();
    // Discovered, default activation, never running: stopped, with the
    // configured (or default) port echoed for the UI.
    write_settings(&root, &serde_json::json!({"port": 19999}));
    let status = block_on_current_thread(core.widgets_status()).unwrap();
    assert_eq!(status.state, WidgetsState::Stopped);
    assert_eq!(status.port, 19999);
    // Disabled plugin: disabled, no probe attempted.
    core.set_plugin_activation(GATEWAY_PLUGIN_ID, true, false);
    let status = block_on_current_thread(core.widgets_status()).unwrap();
    assert_eq!(status.state, WidgetsState::Disabled);
    std::fs::remove_dir_all(&root).ok();
}

#[test]
fn status_reports_missing_for_unknown_plugins() {
    // An empty plugin root keeps the test hermetic: the
    // operator's real plugin directory can carry an installed
    // gateway, which would resolve to Stopped instead of
    // Missing on any machine that has run the app.
    let root = temp_root("missing");
    let manager = PluginManager::new(vec![PluginRoot {
        path: root.join("packages"),
        source: PluginSource::Development,
    }]);
    manager.scan().expect("test scan");
    let mut core = AppCore::new(Arc::new(NullEmitter));
    core.plugins = Arc::new(manager);
    let status = block_on_current_thread(core.widgets_status()).unwrap();
    assert_eq!(status.state, WidgetsState::Missing);
    assert_eq!(status.port, GATEWAY_DEFAULT_PORT);
}

#[test]
fn status_line_parsing_rejects_garbage() {
    assert_eq!(parse_http_status(b"HTTP/1.1 200 OK\r\n"), Some(200));
    assert_eq!(parse_http_status(b"HTTP/1.0 404 Not Found\n"), Some(404));
    assert_eq!(parse_http_status(b""), None);
    assert_eq!(parse_http_status(b"not http at all"), None);
    assert_eq!(parse_http_status(b"HTTP/1.1 nope\r\n"), None);
    assert_eq!(parse_http_status(b"\xff\xfe binary"), None);
}

/// Minimal single-threaded block_on so status/probe tests need no
/// runtime fixture. The futures only touch loopback TCP.
fn block_on_current_thread<F: std::future::Future>(future: F) -> F::Output {
    tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()
        .expect("test runtime")
        .block_on(future)
}

/// Serves canned `(path-prefix, status)` answers on loopback until
/// `hits` connections complete. Returns the bound port.
fn serve_canned(responses: Vec<(&'static str, u16)>, hits: usize) -> u16 {
    let listener = std::net::TcpListener::bind("127.0.0.1:0").expect("loopback listener");
    let port = listener.local_addr().expect("port").port();
    std::thread::spawn(move || {
        listener.set_nonblocking(false).expect("blocking listener");
        for _ in 0..hits {
            let Ok((mut stream, _)) = listener.accept() else {
                break;
            };
            use std::io::{Read, Write};
            let mut request = vec![0u8; 4096];
            let Ok(read) = stream.read(&mut request) else {
                continue;
            };
            let head = String::from_utf8_lossy(&request[..read]);
            let path = head.split_whitespace().nth(1).unwrap_or("/");
            let status = responses
                .iter()
                .find(|(prefix, _)| path.starts_with(prefix))
                .map(|(_, status)| *status)
                .unwrap_or(404);
            let reason = if status == 200 { "OK" } else { "Not Found" };
            let body = if status == 200 { "ok" } else { "missing" };
            let _ = write!(
                stream,
                "HTTP/1.0 {status} {reason}\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
                body.len()
            );
        }
    });
    port
}

#[test]
fn probe_classifies_listeners_and_refusals() {
    // Nothing listening: refused fast (TEST-NET port stays closed).
    let outcome = block_on_current_thread(probe_gateway("127.0.0.1".parse().unwrap(), 9));
    assert_eq!(outcome, ProbeOutcome::NotListening);
    // Healthy gateway shape: /health plus every bundle answers 200.
    let port = serve_canned(
        vec![("/health", 200), ("/widgets/", 200)],
        1 + PROBE_WIDGETS.len(),
    );
    let outcome = block_on_current_thread(probe_gateway("127.0.0.1".parse().unwrap(), port));
    assert_eq!(outcome, ProbeOutcome::Ready);
    // Health OK but bundles missing: assets missing, not unreachable.
    let port = serve_canned(vec![("/health", 200)], 2);
    let outcome = block_on_current_thread(probe_gateway("127.0.0.1".parse().unwrap(), port));
    assert_eq!(outcome, ProbeOutcome::AssetsMissing);
    // Wrong answers on a live socket: bad gateway, not starting.
    let port = serve_canned(vec![("/health", 500)], 1);
    let outcome = block_on_current_thread(probe_gateway("127.0.0.1".parse().unwrap(), port));
    assert_eq!(outcome, ProbeOutcome::BadGateway);
}
