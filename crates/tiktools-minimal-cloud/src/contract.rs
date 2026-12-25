use serde::{Deserialize, Serialize};

#[derive(Serialize, Deserialize, PartialEq, Clone, Copy)]
#[cfg_attr(test, derive(schemars::JsonSchema))]
#[serde(rename_all = "lowercase")]
pub enum Theme {
    Light,
    Dark,
    System,
}

/// Portable values only. Secret variables must never be submitted.
#[derive(Serialize, Deserialize, PartialEq, Clone)]
#[cfg_attr(test, derive(schemars::JsonSchema))]
#[serde(untagged)]
pub enum Variable {
    Boolean(bool),
    Integer(
        #[cfg_attr(test, schemars(range(min=-9007199254740991i64,max=9007199254740991u64)))] i64,
    ),
    Text(#[cfg_attr(test, schemars(length(max = 512)))] String),
    List(#[cfg_attr(test, schemars(length(max = 16)))] Vec<Item>),
}

#[derive(Serialize, Deserialize, PartialEq, Clone)]
#[cfg_attr(test, derive(schemars::JsonSchema))]
pub struct Item(#[cfg_attr(test, schemars(length(max = 32)))] pub String);

/// The complete document registry. IDs retain their document type across edits.
#[derive(Serialize, Deserialize, PartialEq, Clone)]
#[cfg_attr(test, derive(schemars::JsonSchema))]
#[serde(tag = "schema", deny_unknown_fields)]
pub enum Document {
    #[serde(rename = "preferences/v1")]
    Preferences { theme: Theme, reduced_motion: bool },
    /// Desired state only. Does not grant installation or execution authority.
    #[serde(rename = "plugin-selection/v1")]
    PluginSelection {
        #[cfg_attr(test, schemars(regex(pattern = r"^[a-z][a-z0-9._-]{1,127}$")))]
        plugin_id: String,
        #[cfg_attr(test, schemars(length(min = 5, max = 128)))]
        version: String,
        enabled: bool,
    },
    #[serde(rename = "variable/v1")]
    Variable {
        #[cfg_attr(test, schemars(regex(pattern = r"^[A-Za-z_][A-Za-z0-9_.-]{0,63}$")))]
        name: String,
        value: Variable,
    },
    #[serde(rename = "note/v1")]
    Note {
        #[cfg_attr(test, schemars(length(min = 1, max = 512)))]
        text: String,
    },
    #[serde(rename = "task/v1")]
    Task {
        #[cfg_attr(test, schemars(length(min = 1, max = 512)))]
        title: String,
        done: bool,
    },
}

#[derive(Serialize, Deserialize)]
#[cfg_attr(test, derive(schemars::JsonSchema))]
#[serde(deny_unknown_fields)]
pub struct Write {
    /// Zero creates a new ID. Updates require the last observed revision.
    #[cfg_attr(test, schemars(range(max = 9007199254740990u64)))]
    pub expected_revision: u64,
    pub document: Document,
}

#[derive(Serialize, Deserialize, PartialEq)]
#[cfg_attr(test, derive(schemars::JsonSchema))]
#[serde(deny_unknown_fields)]
pub struct Record {
    #[cfg_attr(test, schemars(regex(pattern = r"^[a-z][a-z0-9-]{0,63}$")))]
    pub id: String,
    #[cfg_attr(test, schemars(range(min = 1, max = 9007199254740991u64)))]
    pub revision: u64,
    pub document: Document,
}

#[derive(Serialize, Deserialize)]
#[cfg_attr(test, derive(schemars::JsonSchema))]
#[serde(deny_unknown_fields)]
pub struct Snapshot {
    #[cfg_attr(test, schemars(regex(pattern = r"^[a-z][a-z0-9-]{0,63}$")))]
    pub owner: String,
    #[cfg_attr(test, schemars(length(min = 1, max = 64)))]
    pub records: Vec<Record>,
}

#[derive(Serialize, Deserialize)]
#[cfg_attr(test, derive(schemars::JsonSchema))]
#[serde(deny_unknown_fields)]
pub struct Backup {
    schema: BackupVersion,
    pub snapshot: Snapshot,
    #[cfg_attr(test, schemars(regex(pattern = r"^[a-f0-9]{64}$")))]
    mac: String,
}

#[derive(Serialize, Deserialize)]
#[cfg_attr(test, derive(schemars::JsonSchema))]
enum BackupVersion {
    #[serde(rename = "backup/v2")]
    V2,
}

#[derive(Serialize, Deserialize)]
#[cfg_attr(test, derive(schemars::JsonSchema))]
#[serde(deny_unknown_fields)]
pub struct Release {
    pub publisher: String,
    pub plugin: String,
    pub version: [u32; 3],
    pub commit: String,
    pub sha256: String,
}

#[derive(Serialize, Deserialize)]
#[cfg_attr(test, derive(schemars::JsonSchema))]
#[serde(deny_unknown_fields)]
pub struct Review {
    pub release: Release,
    pub signature: String,
    pub approved: bool,
}

#[derive(Serialize, Deserialize)]
#[cfg_attr(test, derive(schemars::JsonSchema))]
pub struct Listing {
    pub source: String,
    pub artifact: String,
    pub review: Review,
}

#[test]
fn generated_contract_matches_server() {
    use schemars::schema_for;
    let generated = serde_json::json!({
        "backup": schema_for!(Backup),
        "catalog": schema_for!(Listing),
        "document": schema_for!(Document),
        "record": schema_for!(Record),
        "write": schema_for!(Write),
    });
    let pinned: serde_json::Value = serde_json::from_str(include_str!("../schemas.json")).unwrap();
    for (name, schema) in pinned.as_object().unwrap() {
        assert_eq!(generated.get(name), Some(schema), "{name}");
    }
    assert_eq!(generated, pinned);
}
