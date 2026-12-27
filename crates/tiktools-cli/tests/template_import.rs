//! Template/profile import over the real binary: each test spawns
//! `tiktools --standalone` under an isolated `TIKTOOLS_HOME`, so the full
//! path (argv parsing, template engine, record creation, gallery) is
//! exercised without touching real user data or a running host.

use std::path::PathBuf;
use std::process::{Command, Stdio};
use std::time::{Duration, Instant};
use std::{io::Read, thread};

use serde_json::Value;

fn repo_path(relative: &str) -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("../../")
        .join(relative)
}

fn isolated_home(label: &str) -> PathBuf {
    let nanos = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|elapsed| elapsed.as_nanos())
        .unwrap_or(0);
    let path = std::env::temp_dir().join(format!(
        "tiktools-test-{}-{label}-{nanos}",
        std::process::id()
    ));
    std::fs::create_dir_all(&path).expect("create isolated home");
    std::fs::create_dir_all(path.join("data")).unwrap();
    for file in [
        "tiktok-points.db",
        "tiktok-automation.db",
        "tiktok-analytics.db",
    ] {
        std::fs::File::create(path.join("data").join(file)).unwrap();
    }
    path
}

fn command(home: &std::path::Path, args: &[&str]) -> Command {
    let mut command = Command::new(env!("CARGO_BIN_EXE_tiktools"));
    command
        .args(args)
        .env("TIKTOOLS_HOME", home)
        .env("TIKTOOLS_CLOUD_ORIGIN", "")
        .env_remove("TIKTOOLS_SESSION_COOKIE");
    for (key, folder) in [
        ("TIKTOOLS_DATA_DIR", "data"),
        ("TIKTOOLS_PLUGINS_DIR", "plugins"),
        ("TIKTOOLS_PLUGIN_DATA_DIR", "plugin-data"),
        ("TIKTOOLS_BUILTIN_PLUGINS_DIR", "builtins"),
        ("TIKTOOLS_DEV_PLUGINS_DIR", "dev-plugins"),
        ("TIKTOOLS_LOG_DIR", "logs"),
        ("TIKTOOLS_TEMP_DIR", "temp"),
    ] {
        command.env(key, home.join(folder));
    }
    command
}

fn run(home: &std::path::Path, args: &[&str]) -> (bool, String, String) {
    let output = command(home, args).output().expect("spawn tiktools");
    (
        output.status.success(),
        String::from_utf8_lossy(&output.stdout).into_owned(),
        String::from_utf8_lossy(&output.stderr).into_owned(),
    )
}

fn rejects_expansion_before_effect(home: &std::path::Path, args: &[&str]) {
    let mut full = vec!["--standalone", "--json"];
    full.extend(args.iter());
    let started = Instant::now();
    let mut child = command(home, &full)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .expect("spawn bounded import");
    // Drain both pipes while polling, just as Command::output does. A regression
    // that prints expanded source must not deadlock this deadline assertion.
    fn drain(mut reader: impl Read + Send + 'static) -> thread::JoinHandle<Vec<u8>> {
        thread::spawn(move || {
            let mut captured = Vec::new();
            reader
                .by_ref()
                .take(16 * 1024)
                .read_to_end(&mut captured)
                .unwrap();
            std::io::copy(&mut reader, &mut std::io::sink()).unwrap();
            captured
        })
    }
    let stdout = drain(child.stdout.take().unwrap());
    let stderr = drain(child.stderr.take().unwrap());
    let mut timed_out = false;
    let status = loop {
        if let Some(status) = child.try_wait().unwrap() {
            break status;
        }
        if started.elapsed() > Duration::from_secs(30) {
            let _ = child.kill();
            timed_out = true;
            break child.wait().unwrap();
        }
        thread::sleep(Duration::from_millis(10));
    };
    let stdout = stdout.join().unwrap();
    let stderr = stderr.join().unwrap();
    let text = format!(
        "{}{}",
        String::from_utf8_lossy(&stdout),
        String::from_utf8_lossy(&stderr)
    );
    assert!(
        !timed_out,
        "bounded import exceeded its 30-second deadline: {args:?}; captured output: {text}"
    );
    assert!(!status.success(), "oversized expansion was accepted");
    assert!(
        text.contains("too_large") && text.contains("Template expansion exceeds"),
        "{text}"
    );
    assert!(
        !text.contains("private-expansion-source"),
        "error exposed source"
    );
}

fn no_import_effects(home: &std::path::Path) {
    let library = run_json(home, &["api", "call", "automation.library.snapshot", "{}"]);
    assert_eq!(library["definitions"]["actions"], serde_json::json!([]));
    assert_eq!(library["definitions"]["events"], serde_json::json!([]));
    assert_eq!(library["catalog"]["packs"], serde_json::json!([]));
    assert_eq!(library["catalog"]["templates"], serde_json::json!([]));
    let state = run_json(home, &["api", "call", "automation.library.get", "{}"]);
    assert!(state["pending"].is_null());
    assert_eq!(state["recent"], serde_json::json!([]));
}

fn run_json(home: &std::path::Path, args: &[&str]) -> Value {
    let mut full = vec!["--standalone", "--json"];
    full.extend(args.iter());
    let (ok, stdout, stderr) = run(home, &full);
    assert!(
        ok,
        "command failed: {args:?}\nstderr: {stderr}\nstdout: {stdout}"
    );
    serde_json::from_str(&stdout).expect("stdout is JSON")
}

#[test]
fn template_import_creates_records_and_gallery_entry() {
    let home = isolated_home("template-import");
    let template =
        repo_path("tests/fixtures/migrations/v1/templates/minecraft-gift-command.tiktemplate.json");
    assert!(template.is_file(), "example template ships with the repo");

    let imported = run_json(
        &home,
        &[
            "template",
            "import",
            template.to_str().expect("utf8 path"),
            "--param",
            "giftName=Rose",
        ],
    );
    let entries = imported
        .get("imported")
        .and_then(Value::as_array)
        .expect("imported array");
    assert_eq!(entries.len(), 1);
    assert_eq!(entries[0]["liveImport"]["status"], "legacy-review-required");
    assert_eq!(entries[0]["event"]["enabled"], false);
    assert_eq!(entries[0]["actions"][0]["enabled"], false);
    assert_eq!(imported.get("savedToGallery"), Some(&Value::Bool(true)));
    let event_id = entries[0]
        .get("event")
        .and_then(|event| event.get("id"))
        .and_then(Value::as_str)
        .expect("created event id");

    let list = run_json(&home, &["automation", "list", "--kind", "all"]);
    let events = list
        .get("events")
        .and_then(Value::as_array)
        .expect("events");
    let actions = list
        .get("actions")
        .and_then(Value::as_array)
        .expect("actions");
    assert!(events
        .iter()
        .any(|entry| entry.get("id").and_then(Value::as_str) == Some(event_id)));
    assert_eq!(actions.len(), 1);
    // Params resolved at creation; the stored URL host is literal while the
    // runtime span survives for per-gift rendering.
    let config = actions[0].get("config").expect("action config");
    assert_eq!(
        config.get("url").and_then(Value::as_str),
        Some("http://127.0.0.1:8080/api/chat")
    );
    let body = config.get("body").and_then(Value::as_str).expect("body");
    assert!(
        body.contains("/give @p minecraft:apple"),
        "body keeps command: {body}"
    );
    assert!(
        body.contains("{{ event.data.repeatCount }}"),
        "runtime span survives: {body}"
    );
    let stored = events
        .iter()
        .find(|entry| entry.get("id").and_then(Value::as_str) == Some(event_id))
        .expect("stored event");
    assert_eq!(stored["trigger"], entries[0]["event"]["trigger"]);
    assert_eq!(stored["enabled"], false);
    assert_eq!(actions[0]["enabled"], false);
    assert_eq!(
        stored
            .get("filters")
            .and_then(|filters| filters.get(0))
            .and_then(|filter| filter.get("value")),
        Some(&Value::String("Rose".to_owned()))
    );

    let gallery = run_json(&home, &["template", "list"]);
    let customs = gallery
        .get("templates")
        .and_then(Value::as_array)
        .expect("gallery");
    assert!(customs
        .iter()
        .any(|entry| entry.get("id").and_then(Value::as_str) == Some("minecraft-gift-command")));
    let native = run_json(&home, &["api", "call", "automation.library.get", "{}"]);
    assert!(native["pending"].is_null());
    assert_eq!(native["recent"].as_array().unwrap().len(), 1);
    assert_eq!(native["recent"][0]["intent"]["operation"], "apply-template");
    assert_eq!(native["recent"][0]["receipt"]["affectedResources"], 3);
    assert_eq!(
        imported["acknowledgement"]["command"]["commandId"],
        native["recent"][0]["intent"]["commandId"]
    );

    let _ = std::fs::remove_dir_all(&home);
}

#[test]
fn profile_dry_run_plans_every_rule_offline() {
    let home = isolated_home("profile-dryrun");
    let profile =
        repo_path("tests/fixtures/migrations/v1/profiles/minecraft-gifts.tikprofile.json");
    assert!(profile.is_file(), "example profile ships with the repo");

    // No host needed: dry-run never connects.
    let planned = run_json(
        &home,
        &[
            "template",
            "profile-import",
            profile.to_str().expect("utf8 path"),
            "--dry-run",
            "--param",
            "commandPort=9090",
        ],
    );
    assert_eq!(planned.get("dryRun"), Some(&Value::Bool(true)));
    let plans = planned
        .get("plans")
        .and_then(Value::as_array)
        .expect("plans");
    assert_eq!(plans.len(), 6);
    for plan in plans {
        let url = plan
            .get("actions")
            .and_then(|actions| actions.get(0))
            .and_then(|action| action.get("config"))
            .and_then(|config| config.get("url"))
            .and_then(Value::as_str)
            .expect("plan action url");
        assert_eq!(
            url, "http://127.0.0.1:9090/api/chat",
            "CLI param wins: {url}"
        );
        let trigger = plan
            .get("requirements")
            .and_then(|requirements| requirements.get("trigger"))
            .and_then(Value::as_str)
            .expect("requirement trigger");
        assert!(trigger.starts_with("tiktok."));
        assert_eq!(plan["liveImport"]["status"], "legacy-review-required");
        assert_eq!(plan["event"]["enabled"], false);
        assert_eq!(plan["actions"][0]["enabled"], false);
    }

    // Dry-run creates nothing.
    let list = run_json(&home, &["automation", "list", "--kind", "all"]);
    assert!(list
        .get("events")
        .and_then(Value::as_array)
        .is_some_and(Vec::is_empty));
    assert!(list
        .get("actions")
        .and_then(Value::as_array)
        .is_some_and(Vec::is_empty));

    let _ = std::fs::remove_dir_all(&home);
}

#[test]
fn profile_import_creates_all_rules_then_exports() {
    let home = isolated_home("profile-roundtrip");
    let profile =
        repo_path("tests/fixtures/migrations/v1/profiles/minecraft-gifts.tikprofile.json");

    let imported = run_json(
        &home,
        &[
            "template",
            "profile-import",
            profile.to_str().expect("utf8 path"),
        ],
    );
    assert_eq!(
        imported.get("profile"),
        Some(&Value::String("minecraft-gifts".to_owned()))
    );
    assert_eq!(
        imported
            .get("imported")
            .and_then(Value::as_array)
            .map(Vec::len),
        Some(6)
    );

    let list = run_json(&home, &["automation", "list", "--kind", "all"]);
    assert_eq!(
        list.get("events").and_then(Value::as_array).map(Vec::len),
        Some(6)
    );
    assert_eq!(
        list.get("actions").and_then(Value::as_array).map(Vec::len),
        Some(6)
    );
    for key in ["events", "actions"] {
        assert!(list[key]
            .as_array()
            .unwrap()
            .iter()
            .all(|row| row["enabled"] == false));
    }
    let library = run_json(&home, &["api", "call", "automation.library.snapshot", "{}"]);
    assert_eq!(library["catalog"]["activeId"], "minecraft-gifts");
    assert_eq!(
        library["catalog"]["packs"][0]["eventIds"]
            .as_array()
            .unwrap()
            .len(),
        6
    );
    assert_eq!(library["catalog"]["templates"].as_array().unwrap().len(), 6);
    let native = run_json(&home, &["api", "call", "automation.library.get", "{}"]);
    assert_eq!(native["recent"].as_array().unwrap().len(), 1);
    assert_eq!(native["recent"][0]["intent"]["operation"], "import-profile");

    let out = home.join("roundtrip.tikprofile.json");
    let exported = run_json(
        &home,
        &[
            "template",
            "profile-export",
            "--out",
            out.to_str().expect("utf8 path"),
        ],
    );
    assert_eq!(exported.get("entries").and_then(Value::as_u64), Some(6));
    let text = std::fs::read_to_string(&out).expect("profile file written");
    let doc: Value = serde_json::from_str(&text).expect("profile file is JSON");
    assert_eq!(doc.get("profileVersion"), Some(&Value::Number(1.into())));

    let _ = std::fs::remove_dir_all(&home);
}

#[test]
fn multi_template_import_is_one_native_transaction_and_no_save_keeps_gallery_empty() {
    let home = isolated_home("template-native-batch");
    let original: Value = serde_json::from_str(
        &std::fs::read_to_string(repo_path(
            "tests/fixtures/migrations/v1/templates/minecraft-gift-command.tiktemplate.json",
        ))
        .unwrap(),
    )
    .unwrap();
    let mut second = original.clone();
    second["id"] = Value::String("second-template".into());
    let document = home.join("templates.json");
    std::fs::write(
        &document,
        serde_json::to_vec(&vec![original, second]).unwrap(),
    )
    .unwrap();
    let imported = run_json(
        &home,
        &[
            "template",
            "import",
            document.to_str().unwrap(),
            "--no-save",
            "--disabled",
        ],
    );
    assert_eq!(imported["imported"].as_array().unwrap().len(), 2);
    assert_eq!(imported["savedToGallery"], false);
    let library = run_json(&home, &["api", "call", "automation.library.snapshot", "{}"]);
    assert_eq!(
        library["definitions"]["actions"].as_array().unwrap().len(),
        2
    );
    assert_eq!(
        library["definitions"]["events"].as_array().unwrap().len(),
        2
    );
    assert_eq!(library["catalog"]["templates"], serde_json::json!([]));
    for key in ["actions", "events"] {
        assert!(library["definitions"][key]
            .as_array()
            .unwrap()
            .iter()
            .all(|row| row["enabled"] == false));
    }
    let native = run_json(&home, &["api", "call", "automation.library.get", "{}"]);
    assert_eq!(native["recent"].as_array().unwrap().len(), 1);
    assert_eq!(native["recent"][0]["receipt"]["affectedResources"], 5);
    let _ = std::fs::remove_dir_all(home);
}

#[test]
fn reusable_profile_template_creates_each_graph_but_upserts_one_gallery_copy() {
    let home = isolated_home("profile-reused-template");
    let mut profile: Value = serde_json::from_str(
        &std::fs::read_to_string(repo_path(
            "tests/fixtures/migrations/v1/profiles/minecraft-gifts.tikprofile.json",
        ))
        .unwrap(),
    )
    .unwrap();
    let first = profile["templates"][0].clone();
    profile["id"] = Value::String("reused-profile".into());
    profile["name"] = Value::String("Reusable profile".into());
    profile["templates"] = serde_json::json!([first, first]);
    let file = home.join("reused.tikprofile.json");
    std::fs::write(&file, serde_json::to_vec(&profile).unwrap()).unwrap();
    let result = run_json(
        &home,
        &["template", "profile-import", file.to_str().unwrap()],
    );
    assert_eq!(result["imported"].as_array().unwrap().len(), 2);
    let library = run_json(&home, &["api", "call", "automation.library.snapshot", "{}"]);
    assert_eq!(
        library["definitions"]["actions"].as_array().unwrap().len(),
        2
    );
    assert_eq!(
        library["definitions"]["events"].as_array().unwrap().len(),
        2
    );
    assert_eq!(library["catalog"]["templates"].as_array().unwrap().len(), 1);
    assert_eq!(library["catalog"]["activeId"], "reused-profile");
    let history = run_json(&home, &["api", "call", "automation.library.get", "{}"]);
    assert_eq!(history["recent"].as_array().unwrap().len(), 1);
    let _ = std::fs::remove_dir_all(home);
}

#[test]
fn oversized_string_expansion_fails_before_materializing_graph_gallery_or_native_intent() {
    let home = isolated_home("template-expansion-bound");
    let template = serde_json::json!({"templateVersion":1,"id":"expansion-template","title":"Expansion fixture","description":"","icon":"plugin",
        "params":{"type":"object","properties":{"p":{"type":"string","default":"private-expansion-source".repeat(500)}}},
        "actions":[{"name":"Expanded action","typeId":"core.log","enabled":false,"config":{"message":"{{params.p}}".repeat(2000)}}],
        "event":{"name":"Expanded event","enabled":false,"trigger":"live.chat","filters":[],"cooldownMs":0,"cooldownScope":"global","runMode":"all"}});
    let template_file = home.join("expansion.tiktemplate.json");
    std::fs::write(&template_file, serde_json::to_vec(&template).unwrap()).unwrap();
    let profile = serde_json::json!({"profileVersion":1,"id":"expansion-profile","name":"Expansion profile","description":"","params":{},"templates":[{"template":template,"params":{}}]});
    let profile_file = home.join("expansion.tikprofile.json");
    std::fs::write(&profile_file, serde_json::to_vec(&profile).unwrap()).unwrap();
    for (verb, path) in [
        ("import", &template_file),
        ("profile-import", &profile_file),
    ] {
        assert!(std::fs::metadata(path).unwrap().len() < 65_536);
        for dry in [false, true] {
            let mut args = vec!["template", verb, path.to_str().unwrap()];
            if dry {
                args.push("--dry-run");
            }
            rejects_expansion_before_effect(&home, &args);
        }
    }
    no_import_effects(&home);
    let _ = std::fs::remove_dir_all(home);
}

#[test]
fn profile_expansion_shares_one_aggregate_budget_across_actual_and_dry_run_entries() {
    let home = isolated_home("profile-aggregate-expansion");
    let actions:Vec<_>=(0..8).map(|index|serde_json::json!({"name":format!("Action {index}"),"typeId":"core.log","enabled":false,"config":{"message":"{{params.p}}".repeat(7)}})).collect();
    let template = serde_json::json!({"templateVersion":1,"id":"aggregate-template","title":"Aggregate fixture","description":"","icon":"plugin","actions":actions,
        "event":{"name":"Aggregate event","enabled":false,"trigger":"live.chat","filters":[],"cooldownMs":0,"cooldownScope":"global","runMode":"all"}});
    let profile = serde_json::json!({"profileVersion":1,"id":"aggregate-profile","name":"Aggregate profile","description":"","params":{"p":"s".repeat(32_000)},
        "templates":vec![serde_json::json!({"template":template,"params":{}});5]});
    let file = home.join("aggregate.tikprofile.json");
    std::fs::write(&file, serde_json::to_vec(&profile).unwrap()).unwrap();
    assert!(std::fs::metadata(&file).unwrap().len() < 65_536);
    for dry in [false, true] {
        let mut args = vec!["template", "profile-import", file.to_str().unwrap()];
        if dry {
            args.push("--dry-run");
        }
        rejects_expansion_before_effect(&home, &args);
    }
    no_import_effects(&home);
    let _ = std::fs::remove_dir_all(home);
}

#[test]
fn template_export_writes_reimportable_template() {
    let home = isolated_home("template-export-roundtrip");
    let template =
        repo_path("tests/fixtures/migrations/v1/templates/minecraft-gift-command.tiktemplate.json");
    let original: Value = serde_json::from_slice(&std::fs::read(&template).unwrap()).unwrap();
    let imported = run_json(
        &home,
        &["template", "import", template.to_str().expect("utf8 path")],
    );
    let event_id = imported["imported"][0]["event"]["id"]
        .as_str()
        .expect("created event id");
    let out = home.join("exported.tiktemplate.json");

    let exported = run_json(
        &home,
        &[
            "template",
            "export",
            "--event",
            event_id,
            "--out",
            out.to_str().expect("utf8 path"),
            "--title",
            "Exported gift command",
            "--id",
            "exported-gift-command",
        ],
    );
    assert_eq!(exported["template"], "exported-gift-command");
    let document: Value =
        serde_json::from_str(&std::fs::read_to_string(&out).expect("exported template is written"))
            .expect("exported template is JSON");
    assert_eq!(document["templateVersion"], 1);
    assert_eq!(document["id"], "exported-gift-command");
    assert_eq!(document["title"]["default"], "Exported gift command");
    let original_trigger = original["event"]["trigger"].as_str().unwrap();
    assert_eq!(document["event"]["trigger"], original_trigger);
    assert_eq!(document["event"]["enabled"], false);
    assert_eq!(document["actions"].as_array().unwrap().len(), 1);
    assert_eq!(document["actions"][0]["typeId"], "core.fetch");
    assert_eq!(
        document["actions"][0]["config"]["url"],
        "http://127.0.0.1:8080/api/chat"
    );

    let reimported = run_json(
        &home,
        &[
            "template",
            "import",
            out.to_str().expect("utf8 path"),
            "--no-save",
        ],
    );
    assert_eq!(reimported["imported"].as_array().unwrap().len(), 1);
    assert_eq!(reimported["imported"][0]["event"]["enabled"], false);
    let list = run_json(&home, &["automation", "list", "--kind", "all"]);
    assert_eq!(list["events"].as_array().unwrap().len(), 2);
    assert_eq!(list["actions"].as_array().unwrap().len(), 2);
    let _ = std::fs::remove_dir_all(home);
}

#[test]
fn template_delete_removes_only_the_gallery_entry() {
    let home = isolated_home("template-delete");
    let template =
        repo_path("tests/fixtures/migrations/v1/templates/minecraft-gift-command.tiktemplate.json");
    run_json(
        &home,
        &["template", "import", template.to_str().expect("utf8 path")],
    );

    let deleted = run_json(&home, &["template", "delete", "minecraft-gift-command"]);
    assert_eq!(deleted["deleted"], "minecraft-gift-command");
    let gallery = run_json(&home, &["template", "list"]);
    assert_eq!(gallery["templates"], serde_json::json!([]));
    let list = run_json(&home, &["automation", "list", "--kind", "all"]);
    assert_eq!(list["events"].as_array().unwrap().len(), 1);
    assert_eq!(list["actions"].as_array().unwrap().len(), 1);
    let native = run_json(&home, &["api", "call", "automation.library.get", "{}"]);
    assert_eq!(native["recent"].as_array().unwrap().len(), 2);
    assert_eq!(
        native["recent"][0]["intent"]["operation"],
        "delete-template"
    );
    assert_eq!(
        deleted["acknowledgement"]["command"]["commandId"],
        native["recent"][0]["intent"]["commandId"]
    );

    let (ok, stdout, stderr) = run(
        &home,
        &[
            "--standalone",
            "--json",
            "template",
            "delete",
            "minecraft-gift-command",
        ],
    );
    assert!(!ok, "missing template delete unexpectedly succeeded");
    assert!(
        format!("{stdout}{stderr}").contains("not in gallery"),
        "stdout: {stdout}\nstderr: {stderr}"
    );
    let after = run_json(&home, &["api", "call", "automation.library.get", "{}"]);
    assert_eq!(after["recent"].as_array().unwrap().len(), 2);
    let _ = std::fs::remove_dir_all(home);
}

#[test]
fn plugin_templates_merge_into_gallery_and_cannot_be_deleted() {
    let home = isolated_home("plugin-template-gallery");
    let plugin = home.join("plugins").join("demo");
    std::fs::create_dir_all(&plugin).unwrap();
    std::fs::write(
        plugin.join("plugin.json"),
        serde_json::json!({
            "schemaVersion": 3,
            "id": "demo",
            "name": "Demo",
            "version": "1.0.0",
            "runtime": "declarative",
            "templates": [{
                "templateVersion": 1,
                "id": "greet",
                "title": {"default": "Greet"},
                "actions": [{"name": "Say hi", "typeId": "core.log", "config": {"message": "hi"}}],
                "event": {"name": "On chat", "trigger": "live.chat"}
            }]
        })
        .to_string(),
    )
    .unwrap();

    let gallery = run_json(&home, &["template", "list"]);
    let entries = gallery["templates"].as_array().expect("template rows");
    assert_eq!(entries.len(), 1);
    assert_eq!(entries[0]["id"], "demo/greet");
    assert_eq!(entries[0]["custom"], false);
    assert_eq!(entries[0]["pluginId"], "demo");

    let library = run_json(&home, &["api", "call", "automation.library.snapshot", "{}"]);
    assert_eq!(library["catalog"]["templates"].as_array().unwrap().len(), 1);
    let state = run_json(
        &home,
        &[
            "api",
            "call",
            "app.state.get",
            "{\"keys\":[\"behavior.templates.custom\"]}",
        ],
    );
    assert_eq!(
        state["state"].get("behavior.templates.custom"),
        Some(&Value::String("[]".into()))
    );

    let (ok, stdout, stderr) = run(
        &home,
        &["--standalone", "--json", "template", "delete", "demo/greet"],
    );
    assert!(!ok, "plugin template delete unexpectedly succeeded");
    assert!(
        format!("{stdout}{stderr}").contains("uninstall the plugin"),
        "stdout: {stdout}\nstderr: {stderr}"
    );
    let native = run_json(&home, &["api", "call", "automation.library.get", "{}"]);
    assert_eq!(native["recent"], serde_json::json!([]));
    let _ = std::fs::remove_dir_all(&home);
}

#[test]
fn live_import_preview_and_commit_share_nested_scope() {
    let home = isolated_home("live-import");
    let template = home.join("live.tiktemplate.json");
    let legacy = tiktools_core::contracts::event_catalog::legacy_live_trigger("live.chat").unwrap();
    let native = "org.remakelive.tiktok";
    let document = serde_json::json!({
        "templateVersion": 1, "id": "nested-live", "title": "Nested LIVE",
        "params": {"properties": {"message": {"default": "fixture"}}},
        "actions": [{"name":"Log","typeId":"core.log","enabled":true,"config":{"message":"{{ params.message }}"}}],
        "event": {
            "name":"Imported LIVE", "trigger":legacy, "matchMode":"or", "enabled":true,
            "filters":[{"path":"data.comment","operator":"eq","value":"yes"}],
            "anyOf":[[{"path":"user.uniqueId","operator":"eq","value":"alice"}],
                     [{"path":"user.uniqueId","operator":"eq","value":"bob"}]]
        }
    });
    std::fs::write(&template, document.to_string()).unwrap();
    let path = template.to_str().unwrap();
    let planned = run_json(&home, &["template", "import", path, "--dry-run"]);
    let plan = &planned["plans"][0];
    assert_eq!(plan["liveImport"]["status"], "canonical-tiktok-scoped");
    assert_eq!(plan["event"]["enabled"], true);
    assert_eq!(plan["actions"][0]["enabled"], true);
    assert_eq!(plan["event"]["trigger"], "live.chat");
    assert_eq!(plan["event"]["anyOf"][0][1]["value"], native);
    assert_eq!(plan["event"]["anyOf"][1][1]["value"], native);

    let disabled = run_json(
        &home,
        &[
            "template",
            "import",
            path,
            "--dry-run",
            "--disabled",
            "--event-name",
            "Draft",
            "--action-name",
            "Logging",
        ],
    );
    let draft = &disabled["plans"][0];
    assert_eq!(draft["event"]["enabled"], false);
    assert_eq!(draft["actions"][0]["enabled"], false);
    assert_eq!(draft["event"]["name"], "Draft");
    assert_eq!(draft["actions"][0]["name"], "Logging");
    assert_eq!(draft["event"]["anyOf"], plan["event"]["anyOf"]);

    let imported = run_json(&home, &["template", "import", path]);
    let entry = &imported["imported"][0];
    assert_eq!(entry["liveImport"], plan["liveImport"]);
    assert_eq!(entry["event"]["enabled"], true);
    assert_eq!(entry["actions"][0]["enabled"], true);
    assert_eq!(entry["event"]["filters"], plan["event"]["filters"]);
    assert_eq!(entry["event"]["anyOf"], plan["event"]["anyOf"]);
    assert_eq!(entry["event"]["matchMode"], "or");
    let id = entry["event"]["id"].as_str().unwrap();
    let all = run_json(&home, &["automation", "list", "--kind", "all"]);
    let saved = all["events"]
        .as_array()
        .unwrap()
        .iter()
        .find(|event| event["id"] == id)
        .unwrap();
    assert_eq!(saved["trigger"], "live.chat");
    assert_eq!(saved["anyOf"], plan["event"]["anyOf"]);
    for (platform, user, expected) in [
        (native, "alice", true),
        (native, "unrelated", false),
        ("fixture.external", "alice", false),
    ] {
        let params = serde_json::json!({"event":{
            "type":"live.chat","platform":platform,"user":{"uniqueId":user},"data":{"comment":"yes"}
        }})
        .to_string();
        let result = run_json(&home, &["api", "call", "automation.match", &params]);
        assert_eq!(
            result["events"]
                .as_array()
                .unwrap()
                .iter()
                .any(|event| event["id"] == id),
            expected,
        );
    }

    let mut payload = document.clone();
    payload["actions"][0]["config"]["message"] =
        serde_json::json!("{{ user.nickname }} · {{ event.data.comment }}");
    std::fs::write(&template, payload.to_string()).unwrap();
    let plan = run_json(&home, &["template", "import", path, "--dry-run"]);
    let saved = run_json(&home, &["template", "import", path]);
    for row in [&plan["plans"][0], &saved["imported"][0]] {
        assert_eq!(row["liveImport"]["status"], "canonical-tiktok-scoped");
        assert_eq!(row["event"]["trigger"], "live.chat");
        assert_eq!(row["event"]["anyOf"][0][1]["value"], native);
        assert_eq!(row["actions"][0]["config"], payload["actions"][0]["config"]);
    }

    let mut ambiguous = document;
    ambiguous["actions"][0]["config"]["message"] = serde_json::json!("{{ event.type }}");
    std::fs::write(&template, ambiguous.to_string()).unwrap();
    for flags in [&["--dry-run"][..], &[][..]] {
        let args = ["template", "import", path]
            .into_iter()
            .chain(flags.iter().copied())
            .collect::<Vec<_>>();
        let result = run_json(&home, &args);
        let row = &result[if flags.is_empty() {
            "imported"
        } else {
            "plans"
        }][0];
        assert_eq!(row["liveImport"]["status"], "legacy-review-required");
        assert_eq!(row["event"]["trigger"], legacy);
        assert_eq!(row["event"]["enabled"], false);
        assert_eq!(row["actions"][0]["enabled"], false);
        assert_eq!(row["event"]["anyOf"], ambiguous["event"]["anyOf"]);
        assert_eq!(
            row["actions"][0]["config"],
            ambiguous["actions"][0]["config"]
        );
    }
    std::fs::remove_dir_all(home).unwrap();
}
