#[cfg(feature = "provider-runtime")]
pub(crate) mod dedup;
mod envelope;
pub(crate) use envelope::AutomationEvent;
#[cfg(feature = "provider-runtime")]
mod handlers;
#[cfg(feature = "provider-runtime")]
pub(crate) mod ingress;
mod mapping;
pub(crate) use mapping::{control_feed_text, subscription_fields};
mod publish;
pub(crate) mod pump;
mod session;

#[cfg(feature = "provider-runtime")]
pub(crate) mod totals;

/// Parse command fields after validating the exact preview topic.
pub(crate) fn refresh_preview_chat(event: &mut serde_json::Value) {
    if event.get("type").and_then(serde_json::Value::as_str) == Some("live.chat") {
        if let Some(data) = event
            .get_mut("data")
            .and_then(serde_json::Value::as_object_mut)
        {
            crate::contracts::apply_chat_command_fields(data);
        }
    }
}
