//! Optional chatEmotes metadata on the existing LIVE v1 extension map.
use serde_json::{json, Value};
use tiktools_live::{LiveEnvelope, LivePayload};

const MAX_OCCURRENCES: usize = 64;

/// Only promote provider artwork that names an exact occurrence in the original
/// comment. Offsets are UTF-16 code units, matching the browser's string indices.
pub(super) fn normalize(event: &mut LiveEnvelope) {
    let LivePayload::Chat { comment } = &event.payload else {
        return;
    };
    let Some(Value::Array(entries)) = event.extensions.remove("chatEmotes") else {
        return;
    };
    let units: Vec<_> = comment.encode_utf16().collect();
    let mut cursor = 0;
    let mut occurrences = Vec::new();
    for entry in entries.iter().take(MAX_OCCURRENCES) {
        let (Some(id), Some(token), Some(index), Some(image)) = (
            entry["id"].as_str(),
            entry["shortcode"].as_str(),
            entry["index"].as_u64(),
            entry["imageUrl"].as_str(),
        ) else {
            continue;
        };
        if id.trim().is_empty()
            || id.len() > 128
            || id.chars().any(char::is_control)
            || token.trim().is_empty()
            || token.len() > 128
            || token.chars().any(char::is_control)
            || index > units.len() as u64
            || index < cursor
            || image.len() > 2048
            || !image.starts_with("https://")
            || image.chars().any(char::is_whitespace)
            || !url::Url::parse(image).is_ok_and(|url| {
                url.has_host() && url.username().is_empty() && url.password().is_none()
            })
        {
            continue;
        }
        let start = index as usize;
        let length = token.encode_utf16().count();
        if !units[start..]
            .iter()
            .copied()
            .take(length)
            .eq(token.encode_utf16())
        {
            continue;
        }
        cursor = index + length as u64;
        occurrences.push(json!({"id":id, "shortcode":token, "index":index, "imageUrl":image}));
    }
    if !occurrences.is_empty() {
        event
            .extensions
            .insert("chatEmotes".into(), Value::Array(occurrences));
    }
}
