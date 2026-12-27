//! Contribution index: the precomputed set of processors eligible to run.
//!
//! Scanning every manifest and hitting the database per event does not scale
//! with live chat rates. Instead the host rebuilds this index only when
//! plugin availability or activation changes (install, uninstall, enable,
//! disable), and enrichment looks up one topic in the cached catalog.

use super::EligibleProcessor;
use crate::services::CapabilityBroker;
use std::collections::BTreeMap;
use tiktools_contracts::event_catalog::is_retired_live_trigger;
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

/// Never edit the installed manifest. Only an originally empty list is a
/// wildcard, even if every declared subscription has since been retired.
pub(super) fn active_topics(descriptor: &PluginProcessorDescriptor) -> impl Iterator<Item = &str> {
    descriptor
        .event_types
        .iter()
        .map(String::as_str)
        .filter(|name| !is_retired_live_trigger(name))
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
) -> Vec<EligibleProcessor> {
    ContributionIndex::build(plugins, capabilities, ready).select(event_type)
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

/// Keep each descriptor once, exactly as validated. The two ordered lists
/// for a lookup are disjoint because an empty eventTypes means all topics.
#[derive(Debug, Clone, Default)]
pub(crate) struct ContributionIndex {
    processors: Vec<EligibleProcessor>,
    all_topics: Vec<usize>,
    by_topic: BTreeMap<String, Vec<usize>>,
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
        let mut by_topic = BTreeMap::<String, Vec<usize>>::new();
        for (position, processor) in processors.iter().enumerate() {
            if processor.descriptor.event_types.is_empty() {
                all_topics.push(position);
            }
            for name in active_topics(&processor.descriptor) {
                let slots = by_topic.entry(name.to_owned()).or_default();
                if slots.last() != Some(&position) {
                    slots.push(position);
                }
            }
        }
        Self {
            processors,
            all_topics,
            by_topic,
        }
    }

    /// Merge only the matching positions and catch-alls in selection order.
    /// A retired observation cannot reach even a wildcard processor.
    pub(super) fn select(&self, topic: &str) -> Vec<EligibleProcessor> {
        if is_retired_live_trigger(topic) {
            return Vec::new();
        }
        let mut selected = Vec::new();
        let mut all = self.all_topics.iter().copied().peekable();
        if let Some(subscriptions) = self.by_topic.get(topic) {
            for &slot in subscriptions {
                while let Some(position) = all.next_if(|&pos| pos < slot) {
                    selected.push(self.processors[position].clone());
                }
                selected.push(self.processors[slot].clone());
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
    use serde_json::json;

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
    fn retired_subscriptions_never_turn_into_wildcards_or_duplicate_exact_matches() {
        for entry in tiktools_contracts::event_catalog::EVENTS
            .iter()
            .filter(|row| row.v1)
        {
            let Some(old) = entry.legacy_id else { continue };
            let current = entry.id;
            let index = ContributionIndex::from_ordered(vec![
                processor("first", &[]),
                processor("retired", &[old]),
                processor("both", &[old, "acme.extra", current, current]),
                processor("middle", &[]),
                processor("reverse", &[current, old]),
                processor("direct", &[current]),
                processor("last", &[]),
            ]);
            assert_eq!(index.by_topic.len(), 2);
            assert_eq!(index.by_topic[current].len(), 3);
            assert!(!index.by_topic.contains_key(old));
            let ids = |name: &str| {
                index
                    .select(name)
                    .into_iter()
                    .map(|p| p.processor_id)
                    .collect::<Vec<_>>()
            };
            assert!(ids(old).is_empty());
            assert_eq!(
                ids(current),
                ["first", "both", "middle", "reverse", "direct", "last"]
            );
            assert_eq!(ids("acme.extra"), ["first", "both", "middle", "last"]);
            assert_eq!(ids("acme.unknown"), ["first", "middle", "last"]);
            assert_eq!(
                ids(crate::tests::v1::CHAT_EXTRA),
                ["first", "middle", "last"]
            );
        }
    }
}
