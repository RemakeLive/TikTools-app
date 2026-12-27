#[cfg(feature = "provider-runtime")]
pub(crate) mod dedup;
mod envelope;
pub(crate) use envelope::AutomationEvent;
#[cfg(feature = "provider-runtime")]
mod handlers;
#[cfg(feature = "provider-runtime")]
pub(crate) mod ingress;
mod mapping;
pub(crate) use mapping::{control_feed_text, subscription_data, subscription_fields};
mod publish;
pub(crate) mod pump;
mod session;

#[cfg(feature = "provider-runtime")]
pub(crate) mod totals;

/// Resolve a saved LIVE spelling for selection only. Never rewrite the
/// signed declaration, delivery payload, or permission used for an emit.
#[derive(Clone, Copy)]
pub(crate) struct DispatchTopic<'a> {
    pub(crate) key: &'a str,
    pub(crate) native: bool,
    pub(crate) legacy: bool,
}

impl<'a> DispatchTopic<'a> {
    pub(crate) fn has_native_stamp(platform: Option<&serde_json::Value>) -> bool {
        platform.is_some_and(|id| id == crate::live_platforms::TIKTOK_PROVIDER_ID)
    }

    /// The caller has already normalized an Owner preview, or looked up the
    /// exact key in an index whose historical declarations were compiled.
    pub(crate) fn current(key: &'a str, platform: Option<&serde_json::Value>) -> Self {
        Self {
            key,
            native: Self::has_native_stamp(platform),
            legacy: false,
        }
    }

    pub(crate) fn matches(self, saved: &str) -> bool {
        saved == self.key
            || (self.native && tiktools_contracts::event_catalog::payload_topic(saved) == self.key)
    }

    pub(crate) fn resolve(trigger: &'a str, platform: Option<&serde_json::Value>) -> Option<Self> {
        let key = tiktools_contracts::event_catalog::payload_topic(trigger);
        if key == trigger {
            return Some(Self::current(key, platform));
        }
        // Original native envelopes predate the stamp. A malformed or
        // conflicting value is never evidence of a native observation.
        if !Self::has_native_stamp(platform) && platform.is_some_and(|id| !id.is_null()) {
            return None;
        }
        Some(Self {
            key,
            native: true,
            legacy: true,
        })
    }
}

/// Owner previews have already validated the provider and normalized the topic.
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
