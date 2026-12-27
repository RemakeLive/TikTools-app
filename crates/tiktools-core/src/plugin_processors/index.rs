//! Contribution index: the precomputed set of processors eligible to run.
//!
//! Scanning every manifest and hitting the database per event does not scale
//! with live chat rates. Instead the host rebuilds this index only when
//! plugin availability or activation changes (install, uninstall, enable,
//! disable), and enrichment looks up one topic in the cached catalog.

use super::EligibleProcessor;
use crate::live_events::DispatchTopic;
use crate::services::CapabilityBroker;
use std::collections::BTreeMap;
use tiktools_contracts::event_catalog::payload_topic;
use tiktools_plugin_api::{
    capabilities::{EVENTS_DECIDE, EVENTS_ENRICH},
    manifest::{validate_processor_type, PluginManifest, PluginProcessorDescriptor},
};
use tiktools_plugin_loader::PluginManager;

/// Validated processor descriptors from one plugin manifest, in manifest
/// order. Invalid entries are skipped so one bad descriptor never breaks
/// discovery, mirroring `declared_event_types`.
pub(crate) fn declared_processors(manifest: &PluginManifest) -> Vec<PluginProcessorDescriptor> {
    manifest
        .processor_types
        .iter()
        .filter_map(|entry| {
            if validate_processor_type(entry).is_err() {
                tracing::debug!(
                    plugin = %manifest.id,
                    "skipping invalid processorTypes entry"
                );
                return None;
            }
            serde_json::from_value::<PluginProcessorDescriptor>(entry.clone()).ok()
        })
        .collect()
}

/// Live selection, manual preview and the status panel must agree even
/// when a single plugin declares processors at different stages.
pub(super) fn required_capability(descriptor: &PluginProcessorDescriptor) -> &'static str {
    if descriptor.stage.is_decision() {
        EVENTS_DECIDE
    } else {
        EVENTS_ENRICH
    }
}

/// Collect ready processors with their required capability, sorted by
/// descending priority and then by (plugin id, processor id).
fn collect_indexed_processors(
    plugins: &PluginManager,
    capabilities: &CapabilityBroker,
    ready: impl Fn(&str) -> bool,
) -> Vec<EligibleProcessor> {
    let mut eligible = Vec::new();
    for plugin in plugins.list() {
        let plugin_id = plugin.manifest.id.clone();
        // Declarative packages run no code, so their processorTypes entries
        // (if any) can never enrich an event.
        if plugin.manifest.runtime == tiktools_plugin_api::PluginRuntimeKind::Declarative {
            continue;
        }
        if !ready(&plugin_id) {
            continue;
        }
        for descriptor in declared_processors(&plugin.manifest) {
            let capability = required_capability(&descriptor);
            if capabilities
                .require_capability(&plugin.manifest, capability)
                .is_err()
            {
                tracing::debug!(
                    plugin = %plugin_id,
                    processor = %descriptor.id,
                    capability,
                    "skipping processor: capability not declared"
                );
                continue;
            }
            eligible.push(EligibleProcessor {
                plugin_id: plugin_id.clone(),
                processor_id: descriptor.id.clone(),
                descriptor,
            });
        }
    }
    sort_selection_order(&mut eligible);
    eligible
}

/// One-shot eligibility check without a cached index, for tests and
/// diagnostics. Production enrichment filters the shared [`ContributionIndex`]
/// instead so manifest scans stay off the hot path.
#[cfg(test)]
pub(crate) fn collect_eligible_processors(
    plugins: &PluginManager,
    capabilities: &CapabilityBroker,
    ready: impl Fn(&str) -> bool,
    event_type: &str,
    platform: Option<&serde_json::Value>,
) -> Vec<EligibleProcessor> {
    ContributionIndex::build(plugins, capabilities, ready).eligible_for(event_type, platform)
}

fn sort_selection_order(eligible: &mut [EligibleProcessor]) {
    eligible.sort_by(|left, right| {
        right
            .descriptor
            .priority_value()
            .cmp(&left.descriptor.priority_value())
            .then_with(|| {
                (&left.plugin_id, &left.processor_id).cmp(&(&right.plugin_id, &right.processor_id))
            })
    });
}

/// Position in the priority-ordered catalog. Both spellings of one LIVE
/// topic occupy a single slot. Explicit canonical declarations win.
#[derive(Debug, Clone)]
struct Subscription {
    position: usize,
    native_only: bool,
}

/// Keep each descriptor once, exactly as validated. The two ordered lists
/// for a lookup are disjoint because an empty eventTypes means all topics.
#[derive(Debug, Clone, Default)]
pub(crate) struct ContributionIndex {
    processors: Vec<EligibleProcessor>,
    all_topics: Vec<usize>,
    by_topic: BTreeMap<String, Vec<Subscription>>,
}

impl ContributionIndex {
    pub(crate) fn build(
        plugins: &PluginManager,
        capabilities: &CapabilityBroker,
        ready: impl Fn(&str) -> bool,
    ) -> Self {
        Self::from_ordered(collect_indexed_processors(plugins, capabilities, ready))
    }

    fn from_ordered(processors: Vec<EligibleProcessor>) -> Self {
        let mut all_topics = Vec::new();
        let mut by_topic = BTreeMap::<String, Vec<Subscription>>::new();
        for (position, processor) in processors.iter().enumerate() {
            let declared = &processor.descriptor.event_types;
            if declared.is_empty() {
                all_topics.push(position);
            }
            for name in declared {
                let topic = payload_topic(name);
                let native_only = topic != name;
                let slots = by_topic.entry(topic.to_owned()).or_default();
                // A processor's declarations are visited together, even if
                // other topic names separate the two forms in the manifest.
                if let Some(last) = slots.last_mut().filter(|slot| slot.position == position) {
                    last.native_only &= native_only;
                } else {
                    slots.push(Subscription {
                        position,
                        native_only,
                    });
                }
            }
        }
        Self {
            processors,
            all_topics,
            by_topic,
        }
    }

    #[cfg(test)]
    pub(crate) fn eligible_for(
        &self,
        event_type: &str,
        platform: Option<&serde_json::Value>,
    ) -> Vec<EligibleProcessor> {
        self.select(DispatchTopic::resolve(event_type, platform))
    }

    /// Merge only the matching positions and catch-alls in selection order.
    /// Invalid historical envelopes must not reach either list.
    pub(super) fn select(&self, topic: Option<DispatchTopic<'_>>) -> Vec<EligibleProcessor> {
        let Some(topic) = topic else {
            return Vec::new();
        };
        let mut selected = Vec::new();
        let mut all = self.all_topics.iter().copied().peekable();
        if let Some(subscriptions) = self.by_topic.get(topic.key) {
            for slot in subscriptions {
                if slot.native_only && !topic.native {
                    continue;
                }
                while let Some(position) = all.next_if(|&pos| pos < slot.position) {
                    selected.push(self.processors[position].clone());
                }
                selected.push(self.processors[slot.position].clone());
            }
        }
        selected.extend(all.map(|position| self.processors[position].clone()));
        selected
    }

    #[cfg(test)]
    pub(crate) fn len(&self) -> usize {
        self.processors.len()
    }

    #[cfg(test)]
    pub(crate) fn is_empty(&self) -> bool {
        self.processors.is_empty()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::{json, Value};

    fn processor(id: &str, names: &[&str]) -> EligibleProcessor {
        EligibleProcessor {
            plugin_id: "acme".into(),
            processor_id: id.into(),
            descriptor: serde_json::from_value(json!({
                "id":id, "title":{"default":id}, "eventTypes":names
            }))
            .unwrap(),
        }
    }

    #[test]
    fn one_slot_per_processor_per_live_topic_preserves_selection_order_and_scope() {
        let native = json!(crate::live_platforms::TIKTOK_PROVIDER_ID);
        let other = json!("acme.external");
        for entry in tiktools_contracts::event_catalog::EVENTS
            .iter()
            .filter(|row| row.v1)
        {
            let Some(old) = entry.legacy_id else { continue };
            let current = entry.id;
            let index = ContributionIndex::from_ordered(vec![
                processor("first", &[]),
                processor("native", &[old]),
                processor("both", &[old, "acme.extra", current]),
                processor("middle", &[]),
                processor("reverse", &[current, old]),
                processor("direct", &[current]),
                processor("last", &[]),
            ]);
            assert_eq!(index.by_topic.len(), 2);
            assert_eq!(index.by_topic[current].len(), 4);
            assert!(!index.by_topic.contains_key(old));
            let ids = |name: &str, platform: Option<&Value>| {
                index
                    .eligible_for(name, platform)
                    .into_iter()
                    .map(|p| p.processor_id)
                    .collect::<Vec<_>>()
            };
            let all = [
                "first", "native", "both", "middle", "reverse", "direct", "last",
            ];
            let generic = ["first", "both", "middle", "reverse", "direct", "last"];
            assert_eq!(ids(old, None), all);
            assert_eq!(ids(old, Some(&Value::Null)), all);
            assert_eq!(ids(old, Some(&native)), all);
            assert_eq!(ids(current, Some(&native)), all);
            assert_eq!(ids(current, None), generic);
            assert_eq!(ids(current, Some(&other)), generic);
            for invalid in [&other, &json!(""), &json!(false), &json!({"id":native})] {
                assert!(ids(old, Some(invalid)).is_empty());
            }
            assert_eq!(
                ids("acme.extra", Some(&other)),
                ["first", "both", "middle", "last"]
            );
            assert_eq!(ids("acme.unknown", None), ["first", "middle", "last"]);
        }
    }
}
