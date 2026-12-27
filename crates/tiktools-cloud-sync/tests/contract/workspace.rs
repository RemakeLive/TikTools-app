use cloud_contracts::{WorkspaceChanges, WorkspaceRecord, WorkspaceSnapshot};

#[test]
fn snapshots_and_changes_refuse_duplicates_and_invalid_revisions() {
    let record = WorkspaceRecord {
        collection: "preferences".into(),
        key: "desktop".into(),
        revision: 1,
        deleted: false,
        value: Some(serde_json::json!({"schemaVersion":1,"theme":"dark"})),
    };
    let mut snapshot = WorkspaceSnapshot {
        schema_version: 2,
        cursor: 1,
        records: vec![record.clone()],
    };
    assert!(snapshot.valid());
    snapshot.records.push(record.clone());
    assert!(!snapshot.valid());
    let mut page = WorkspaceChanges {
        changes: vec![record],
        cursor: 1,
        has_more: false,
    };
    assert!(page.valid_after(0));
    assert!(!page.valid_after(1));
    page.cursor = 2;
    assert!(!page.valid_after(0));
}

#[test]
fn v2_snapshot_round_trips_v1_template_and_optional_variables() {
    let template: serde_json::Value = serde_json::from_str(include_str!(
        "../../../../tests/fixtures/migrations/v1/templates/minecraft-gift-command.tiktemplate.json"
    ))
    .unwrap();
    let mut wire = serde_json::json!({
        "schemaVersion": 2,
        "cursor": 2,
        "records": [
            {
                "collection": "rule-templates", "key": template["id"],
                "revision": 1, "deleted": false, "value": template
            },
            {
                "collection": "variables", "key": "ratio",
                "revision": 2, "deleted": false,
                "value": {"schemaVersion": 1, "name": "ratio", "type": "number", "value": 0.25}
            }
        ]
    });
    let snapshot: WorkspaceSnapshot = serde_json::from_value(wire.clone()).unwrap();
    assert!(snapshot.valid());
    assert_eq!(serde_json::to_value(&snapshot).unwrap(), wire);

    for (path, version) in [
        ("/schemaVersion", 3),
        ("/records/0/value/templateVersion", 2),
        ("/records/1/value/schemaVersion", 2),
    ] {
        let field = wire.pointer_mut(path).unwrap();
        let supported = field.take();
        *field = version.into();
        let unsupported: WorkspaceSnapshot = serde_json::from_value(wire.clone()).unwrap();
        assert!(
            !unsupported.valid(),
            "accepted unsupported version at {path}"
        );
        *wire.pointer_mut(path).unwrap() = supported;
    }
}
