use cloud_contracts::portable::{
    document, is_collection, safe, valid_key, validate, values_equivalent, COLLECTIONS,
};
use serde_json::{json, Value};

pub fn template() -> Value {
    json!({"templateVersion":1,"id":"gift-rule","title":"Gift rule","actions":[{"name":"Notify","typeId":"core.notify","config":{}}],"event":{"name":"Gift","trigger":"live.gift"}})
}
#[test]
fn desktop_v1_interchange_fixture_is_accepted() {
    let fixture: Value = serde_json::from_str(include_str!(
        "../../../../tests/fixtures/migrations/v1/templates/minecraft-gift-command.tiktemplate.json"
    ))
    .unwrap();
    assert!(document("template", &fixture));
}
#[test]
fn documents_and_portable_collections_validate() {
    let template = template();
    assert!(document("template", &template));
    assert!(validate("rule-templates", "gift-rule", &template));
    assert!(!validate("rule-templates", "another-rule", &template));
    assert!(document(
        "profile",
        &json!({"profileVersion":1,"id":"gift-pack","name":"Gift pack","templates":[{"template":template}]})
    ));
    assert!(validate(
        "plugin-settings",
        "acme.plugin",
        &json!({"schemaVersion":1,"pluginId":"acme.plugin","settings":{"volume":50}})
    ));
    assert!(validate(
        "preferences",
        "desktop",
        &json!({"schemaVersion":1,"locale":"es-PE","theme":"dark"})
    ));
}
#[test]
fn workspace_accepts_manifest_ids_and_existing_keys_without_truncating_versions() {
    let version = format!("1.0.0+{}", "a".repeat(122));
    assert_eq!(version.len(), 128);
    for id in ["hotkeys", "textintel", "ab..foo", "1.old"] {
        assert!(valid_key("plugin-selections", id));
        assert!(valid_key("plugin-settings", id));
        assert!(validate(
            "plugin-selections",
            id,
            &json!({
                "schemaVersion":1,"pluginId":id,"version":version,"enabled":true
            })
        ));
    }
    assert!(!valid_key("plugin-selections", "A.bad"));
    assert!(!valid_key("plugin-selections", "../outside"));
    let overlong = format!("{version}a");
    assert!(!validate(
        "plugin-selections",
        "hotkeys",
        &json!({
            "schemaVersion":1,"pluginId":"hotkeys","version":overlong,"enabled":true
        })
    ));
}
#[test]
fn secrets_sources_and_unbounded_documents_are_refused() {
    for value in [
        json!({"token":"secret"}),
        json!({"headers":{"Authorization":"Bearer secret"}}),
        json!({"url":"https://user:pass@example.test"}),
        json!({"url":"https://example.test/?api_key=secret"}),
        json!({"registryUrl":"https://other.test"}),
        json!({"large":"a".repeat(8193)}),
    ] {
        assert!(!safe(&value));
    }
    assert!(safe(&json!({"password":{"secretRef":"minecraft"}})));
    assert!(safe(
        &json!({"headers":{"Authorization":"{{ globals.authHeader }}"}})
    ));
    let mut bad = template();
    bad["actions"][0]["script"] = json!("unknown");
    assert!(!document("template", &bad));
    let mut deep = json!(0);
    for _ in 0..26 {
        deep = json!([deep]);
    }
    assert!(!safe(&deep));
}
fn variable(name: &str, kind: &str, value: Value) -> Value {
    json!({"schemaVersion":1,"name":name,"type":kind,"value":value})
}
#[test]
fn variables_accept_each_type_with_a_matching_value() {
    for (name, kind, value) in [
        ("commandPort", "number", json!(46665)),
        ("ratio", "number", json!(0.25)),
        ("negative", "number", json!(-3)),
        ("_flag", "boolean", json!(false)),
        ("greeting.text-1_a", "text", json!("hola")),
        ("empty", "text", json!("")),
        ("tags", "list", json!(["a", "b"])),
        ("none", "list", json!([])),
        ("A1._-b", "text", json!("x")),
    ] {
        let doc = variable(name, kind, value);
        assert!(validate("variables", name, &doc), "{doc}");
        assert!(valid_key("variables", name));
    }
    assert!(is_collection("variables") && is_collection("preferences"));
    assert!(!is_collection("secrets"));
    assert!(
        !COLLECTIONS.contains(&"variables"),
        "the legacy list announced to deployed clients must not grow"
    );
}
#[test]
fn variables_refuse_secrets_wrong_types_bad_names_and_oversize_values() {
    let ok = |n: &str, k: &str, v: Value| validate("variables", n, &variable(n, k, v));
    // Secrets never sync, whatever the value looks like.
    assert!(!ok("apiKey", "secret", json!("hunter2")));
    assert!(!ok("apiKey", "password", json!("x")));
    assert!(!ok("x", "Text", json!("x")));
    // The value must match the declared type.
    assert!(!ok("a", "text", json!(1)));
    assert!(!ok("a", "number", json!("1")));
    assert!(!ok("a", "number", json!(null)));
    assert!(!ok("a", "boolean", json!("true")));
    assert!(!ok("a", "list", json!("a,b")));
    assert!(!ok("a", "list", json!([1])));
    assert!(!ok("a", "list", json!([["nested"]])));
    // Bounds.
    assert!(ok("a", "text", json!("a".repeat(4096))));
    assert!(!ok("a", "text", json!("a".repeat(4097))));
    assert!(ok("a", "list", json!(vec!["a"; 100])));
    assert!(!ok("a", "list", json!(vec!["a"; 101])));
    assert!(ok("a", "list", json!(["ñ".repeat(256)])));
    assert!(!ok("a", "list", json!(["a".repeat(257)])));
    // Key grammar.
    for name in [
        "",
        "9lives",
        "has space",
        "semi;colon",
        "slash/a",
        "{{ x }}",
        "é",
    ] {
        assert!(!valid_key("variables", name), "{name:?}");
    }
    assert!(valid_key("variables", &"k".repeat(64)));
    assert!(!valid_key("variables", &"k".repeat(65)));
    // Key and name must agree; fields are closed and complete.
    assert!(!validate(
        "variables",
        "a",
        &variable("b", "text", json!("x"))
    ));
    let mut extra = variable("a", "text", json!("x"));
    extra["secret"] = json!(true);
    assert!(!validate("variables", "a", &extra));
    let mut version = variable("a", "text", json!("x"));
    version["schemaVersion"] = json!(2);
    assert!(!validate("variables", "a", &version));
    assert!(!validate(
        "variables",
        "a",
        &json!({"schemaVersion":1,"name":"a","type":"text"})
    ));
    assert!(!validate(
        "variables",
        "a",
        &json!({"schemaVersion":1,"name":"a","value":"x"})
    ));
    assert!(!validate("variables", "a", &json!(["a"])));
    // The general credential guards still apply to values.
    assert!(!ok("a", "text", json!("Bearer abcdef")));
    assert!(!ok("a", "text", json!("https://user:pw@example.test/")));
    assert!(!ok("a", "text", json!("-----BEGIN PRIVATE KEY-----")));
}
#[test]
fn jsonb_numeric_equivalence_preserves_exact_decimal_wire_values() {
    let parse = |text| serde_json::from_str::<Value>(text).unwrap();
    for (left, right) in [
        ("1e18", "1000000000000000000"),
        ("1.0000000000000001e18", "1000000000000000100"),
        ("1.0", "1"),
        ("-0.0", "0"),
        ("1e-6", "0.000001"),
        (
            r#"{"data":[1e18,-0.0,{"n":1.0}],"text":"ñ"}"#,
            r#"{"text":"ñ","data":[1000000000000000000,0,{"n":1}]}"#,
        ),
    ] {
        let (left, right) = (parse(left), parse(right));
        assert!(values_equivalent(&left, &right), "{left} != {right}");
        assert!(values_equivalent(&right, &left));
    }
    for (left, right) in [
        ("18446744073709551615", "18446744073709551614"),
        ("18446744073709551615", "1.8446744073709552e19"),
        ("1.0000000000000001e18", "1000000000000000128"),
        ("1e18", "1000000000000000001"),
        (r#"[1,2]"#, r#"[2,1]"#),
        (r#"{"n":1}"#, r#"{"n":"1"}"#),
        (r#"{"n":1}"#, r#"{"n":1,"extra":null}"#),
    ] {
        assert!(
            !values_equivalent(&parse(left), &parse(right)),
            "{left} == {right}"
        );
    }
}

#[test]
fn backend_workspace_preserves_portable_versions_and_local_extensions() {
    use cloud_contracts::WorkspaceSnapshot;
    use tiktools_cloud_sync::{preference_apply, preference_from_native};

    // Same preferences and plugin data as the backend's portable contract tests.
    let wire = json!({
        "schemaVersion": 2,
        "cursor": 2,
        "records": [
            {"collection": "preferences", "key": "desktop", "revision": 1, "deleted": false,
             "value": {"schemaVersion": 1, "locale": "es-PE", "theme": "dark"}},
            {"collection": "plugin-settings", "key": "acme.plugin", "revision": 2, "deleted": false,
             "value": {"schemaVersion": 1, "pluginId": "acme.plugin", "settings": {"volume": 50}}}
        ]
    });
    let mut snapshot: WorkspaceSnapshot = serde_json::from_value(wire.clone()).unwrap();
    assert!(snapshot.valid());
    assert_eq!(serde_json::to_value(&snapshot).unwrap(), wire);
    let mut local = json!({"theme": "light", "windowPlacement": "left"});
    let preferences = snapshot.records[0].value.as_ref().unwrap();
    assert!(preference_apply(&mut local, preferences));
    assert_eq!(local["windowPlacement"], "left");
    assert_eq!(preference_from_native(&local).as_ref(), Some(preferences));
    snapshot.records[1].value.as_mut().unwrap()["settings"]["additional"] = json!(true);
    assert!(snapshot.valid());
    snapshot.schema_version = 3;
    assert!(!snapshot.valid());
    snapshot.schema_version = 2;
    snapshot.records[0].value.as_mut().unwrap()["schemaVersion"] = json!(2);
    assert!(!snapshot.valid());
}

#[test]
fn exponent_overflow_cannot_leave_an_unmatchable_workspace_edit() {
    use cloud_client::{WorkspaceEdit, WorkspaceRecord};

    // #348: this wire format uses float_roundtrip, not arbitrary_precision.
    // A positive overflow fails before staging. Underflow is decoded as zero.
    // Revisit the backend comparator before enabling arbitrary_precision.
    let parse = |token: &str| {
        let raw = format!(
            r#"{{"schemaVersion":1,"pluginId":"acme.plugin","settings":{{"amount":{token}}}}}"#
        );
        serde_json::from_str::<Value>(&raw)
    };
    assert!(parse("1e9999999999999999999999").is_err());
    for token in [
        "1e-9999999999999999999999",
        "1.7976931348623157e308",
        "5e-324",
        "18446744073709551615",
        r#""1e9999999999999999999999""#,
    ] {
        let value = parse(token).unwrap();
        if token.starts_with("1e-") {
            assert_eq!(value["settings"]["amount"], json!(0.0));
        }
        let record = WorkspaceRecord {
            collection: "plugin-settings".into(),
            key: "acme.plugin".into(),
            revision: 1,
            deleted: false,
            value: Some(value.clone()),
        };
        let echo = serde_json::from_slice(&serde_json::to_vec(&record).unwrap()).unwrap();
        assert!(record.valid(1));
        assert!(record.equivalent(&echo), "{token}");
        assert!(WorkspaceEdit::Put(value).matches(&echo), "{token}");
    }
}
