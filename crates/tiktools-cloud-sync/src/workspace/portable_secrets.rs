//! Additional client-side validation for compound names in portable documents.
use super::{secret_fields::is_secret_key, WorkspaceCoordError};
use cloud_client::{WorkspaceEdit, WorkspaceStateError};
use serde_json::Value;

fn reference(value: &Value) -> bool {
    let identifier = |s: &str| {
        !s.is_empty()
            && s.len() <= 128
            && s.bytes()
                .all(|b| b.is_ascii_alphanumeric() || b"._-".contains(&b))
    };
    match value {
        Value::Object(map) if map.len() == 1 => map
            .get("secretRef")
            .and_then(Value::as_str)
            .is_some_and(identifier),
        Value::String(s) => s
            .trim()
            .strip_prefix("{{ globals.")
            .and_then(|s| s.strip_suffix(" }}"))
            .is_some_and(identifier),
        _ => false,
    }
}

fn safe(value: &Value, depth: usize) -> bool {
    depth <= 24
        && match value {
            Value::Object(map) => map.iter().all(|(key, value)| {
                (!is_secret_key(key) || reference(value)) && safe(value, depth + 1)
            }),
            Value::Array(items) => items.iter().all(|value| safe(value, depth + 1)),
            _ => true,
        }
}

pub(super) fn check(edit: &WorkspaceEdit) -> Result<(), WorkspaceCoordError> {
    if matches!(edit, WorkspaceEdit::Put(value) if !safe(value, 0)) {
        return Err(WorkspaceStateError::Invalid.into());
    }
    Ok(())
}

#[test]
fn compound_fields_allow_only_references_in_nested_settings() {
    use serde_json::json;
    for key in [
        "privateKeyPem",
        "apiKeyText",
        "myPrivateKey",
        "apiKeyValue",
        "auth_token_value",
        "server_private_key_pem_value",
        "auth.token.raw",
        "serviceApiKeyBase64",
        "widgetToken",
        "mySecretKey",
    ] {
        let edit = |value: Value| WorkspaceEdit::Put(json!({"settings": [{(key): value}]}));
        assert!(check(&edit(json!("fixture"))).is_err());
        assert!(check(&edit(json!({"secretRef": "local", "extra": true}))).is_err());
        assert!(check(&edit(json!({"secretRef": "local"}))).is_ok());
        assert!(check(&edit(json!("{{ globals.local }}"))).is_ok());
    }
    assert!(check(&WorkspaceEdit::Delete).is_ok());
}
