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
