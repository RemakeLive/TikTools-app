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
pub(crate) struct DispatchTopic<'a> {
    pub(crate) key: &'a str,
    pub(crate) native: bool,
    pub(crate) legacy: bool,
}

impl<'a> DispatchTopic<'a> {
    pub(crate) fn resolve(trigger: &'a str, platform: Option<&serde_json::Value>) -> Option<Self> {
        let key = tiktools_contracts::event_catalog::payload_topic(trigger);
        let legacy = key != trigger;
        let stamped_native =
            platform.is_some_and(|id| id == crate::live_platforms::TIKTOK_PROVIDER_ID);
        // Original native envelopes predate the stamp. A malformed or
        // conflicting value is never evidence of a native observation.
        if legacy && !stamped_native && platform.is_some_and(|id| !id.is_null()) {
            return None;
        }
        Some(Self {
            key,
            native: legacy || stamped_native,
            legacy,
        })
    }
}
