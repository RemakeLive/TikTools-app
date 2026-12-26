//! Pure LIVE import preview policy shared by schema epoch eight and import clients.
use super::{OwnerLibraryEntry, OWNER_LIBRARY_MAX_BYTES};
use crate::control::OperationError;
use schemars::JsonSchema;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use tiktools_contracts::event_catalog::canonical_live_trigger;

pub const LIVE_IMPORT_PREVIEW_VERSION: u32 = 1;

#[derive(Clone, Debug, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct OwnerLiveImportPreviewRequest {
    pub version: u32,
    pub entries: Vec<OwnerLibraryEntry>,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
#[serde(rename_all = "kebab-case")]
pub enum LiveImportStatus {
    Unchanged,
    #[serde(rename = "canonical-tiktok-scoped")]
    CanonicalTikTokScoped,
    LegacyReviewRequired,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct OwnerLiveImportPreview {
    pub version: u32,
    pub entries: Vec<OwnerLibraryEntry>,
    pub statuses: Vec<LiveImportStatus>,
}

/// Prepare a fresh graph before it is shown for review. This does not grant
/// authority or rewrite stored, approved, or submitted command bodies.
pub fn preview_owner_live_import(
    input: OwnerLiveImportPreviewRequest,
) -> Result<OwnerLiveImportPreview, OperationError> {
    if input.version != LIVE_IMPORT_PREVIEW_VERSION {
        return Err(OperationError::invalid(
            "unsupported LIVE import preview version",
        ));
    }
    if input.entries.is_empty()
        || input.entries.len() > 32
        || input.entries.iter().any(|entry| entry.actions.len() > 8)
        || serde_json::to_vec(&input).map_or(true, |bytes| bytes.len() > OWNER_LIBRARY_MAX_BYTES)
    {
        return Err(OperationError::invalid(
            "LIVE import preview exceeds its graph budget",
        ));
    }
    let mut entries = input.entries;
    let statuses = entries
        .iter_mut()
        .map(|entry| {
            let Some(canonical) = entry
                .event
                .get("trigger")
                .and_then(Value::as_str)
                .and_then(canonical_live_trigger)
            else {
                return LiveImportStatus::Unchanged;
            };
            let exact_actions = entry
                .event
                .get("actionIds")
                .and_then(Value::as_array)
                .is_some_and(|ids| {
                    ids.len() == entry.actions.len()
                        && ids.iter().zip(&entry.actions).all(|(id, action)| {
                            id.is_string() && action.get("id") == Some(id) && literal_log(action)
                        })
                });
            if exact_actions {
                if let Some(event) = convert(&entry.event, canonical) {
                    entry.event = event;
                    return LiveImportStatus::CanonicalTikTokScoped;
                }
            }
            LiveImportStatus::LegacyReviewRequired
        })
        .collect();
    Ok(OwnerLiveImportPreview {
        version: input.version,
        entries,
        statuses,
    })
}

fn native_platform_filter() -> Value {
    serde_json::json!({
        "path": "event.platform",
        "operator": "eq",
        "value": crate::live_platforms::TIKTOK_PROVIDER_ID,
    })
}

/// Only the record's own keys count: runtime authority and provenance live in
/// separate tables, so an inline key signals an owner export whose approval or
/// signature scope may bind the legacy trigger itself.
pub(crate) fn record_has_authority_key(document: &Value) -> bool {
    document.as_object().is_some_and(|object| {
        object.keys().any(|key| {
            let key = key.to_ascii_lowercase();
            key.contains("approval")
                || key.contains("authority")
                || key.contains("signature")
                || key.contains("persistedrevision")
        })
    })
}

pub(crate) fn valid_filters(value: Option<&Value>) -> Option<&[Value]> {
    let filters = match value {
        None => return Some(&[]),
        Some(Value::Array(filters)) if filters.len() <= 12 => filters,
        Some(_) => return None,
    };
    filters
        .iter()
        .all(|filter| {
            filter
                .get("path")
                .and_then(Value::as_str)
                .is_some_and(|path| !path.trim().is_empty() && path.len() <= 200)
        })
        .then_some(filters)
}

pub(crate) fn scoped_behavior_event(
    document: &Value,
    canonical: &str,
    filters: &[Value],
    groups: Option<&Vec<Value>>,
) -> Option<Value> {
    let mut migrated = document.clone();
    let object = migrated.as_object_mut()?;
    object.insert("trigger".into(), Value::from(canonical));
    let guard = native_platform_filter();
    let groups = groups.cloned().unwrap_or_default();
    if groups.is_empty() {
        if document.get("matchMode").and_then(Value::as_str) != Some("or") && filters.len() < 12 {
            let mut scoped = filters.to_vec();
            scoped.push(guard);
            object.insert("filters".into(), Value::Array(scoped));
        } else {
            object.insert("anyOf".into(), serde_json::json!([[guard]]));
        }
        return Some(migrated);
    }
    let mut scoped_groups = Vec::with_capacity(groups.len());
    for group in &groups {
        let filters = valid_filters(Some(group))?;
        if filters.is_empty() || filters.len() >= 12 {
            return None;
        }
        let mut scoped = filters.to_vec();
        scoped.push(guard.clone());
        scoped_groups.push(Value::Array(scoped));
    }
    object.insert("anyOf".into(), Value::Array(scoped_groups));
    Some(migrated)
}

pub(crate) fn literal_log(action: &Value) -> bool {
    if action.get("typeId").and_then(Value::as_str) != Some("core.log")
        || record_has_authority_key(action)
    {
        return false;
    }
    let Some(config) = action.get("config").and_then(Value::as_object) else {
        return false;
    };
    config.len() == 1
        && config
            .get("message")
            .and_then(Value::as_str)
            .is_some_and(|message| !message.contains("{{"))
}

fn payload_filter(filter: &Value) -> bool {
    let path = filter
        .get("path")
        .and_then(Value::as_str)
        .unwrap_or_default();
    let path = path.strip_prefix("event.").unwrap_or(path);
    ["data.", "user."].iter().any(|prefix| {
        path.strip_prefix(prefix).is_some_and(|tail| {
            tail.split('.').all(|part| {
                !part.is_empty()
                    && part
                        .bytes()
                        .all(|byte| byte.is_ascii_alphanumeric() || byte == b'_')
            })
        })
    })
}

pub(crate) fn convert(document: &Value, canonical: &str) -> Option<Value> {
    if record_has_authority_key(document)
        || document.get("condition").is_some()
        || document.get("conditions").is_some()
    {
        return None;
    }
    let filters = valid_filters(document.get("filters"))?;
    let groups = match document.get("anyOf") {
        None => None,
        Some(Value::Array(groups)) if groups.len() <= 4 => Some(groups),
        _ => return None,
    };
    if !filters.iter().all(payload_filter)
        || groups.into_iter().flatten().any(|group| {
            !valid_filters(Some(group)).is_some_and(|filters| filters.iter().all(payload_filter))
        })
    {
        return None;
    }
    scoped_behavior_event(document, canonical, filters, groups)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn preview_keeps_approval_bound_graphs_intact() {
        let legacy = tiktools_contracts::event_catalog::legacy_live_trigger("live.chat").unwrap();
        let graph = OwnerLibraryEntry {
            actions: vec![json!({"id":"log","typeId":"core.log","config":{"message":"literal"}})],
            event: json!({"id":"rule","trigger":legacy,"actionIds":["log"],"approval":{"id":"kept"}}),
        };
        let result = preview_owner_live_import(OwnerLiveImportPreviewRequest {
            version: LIVE_IMPORT_PREVIEW_VERSION,
            entries: vec![graph.clone()],
        })
        .unwrap();
        assert_eq!(result.entries, [graph]);
        assert_eq!(result.statuses, [LiveImportStatus::LegacyReviewRequired]);
    }
}
