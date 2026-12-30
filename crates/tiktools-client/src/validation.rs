//! Structural checks shared by automation decoders. Each domain supplies its own diagnostic.
use crate::ClientError;
use serde_json::{Map, Value};

pub(crate) fn exact<'a>(
    value: &'a Value,
    keys: &[&str],
    protocol: fn() -> ClientError,
) -> Result<&'a Map<String, Value>, ClientError> {
    let object = value.as_object().ok_or_else(protocol)?;
    if object.len() != keys.len() || keys.iter().any(|key| !object.contains_key(*key)) {
        return Err(protocol());
    }
    Ok(object)
}

pub(crate) fn text(value: &Value, protocol: fn() -> ClientError) -> Result<&str, ClientError> {
    value.as_str().ok_or_else(protocol)
}
