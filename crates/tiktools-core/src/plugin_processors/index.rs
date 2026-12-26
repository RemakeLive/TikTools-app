//! Contribution index: the precomputed set of processors eligible to run.
//!
//! Scanning every manifest and hitting the database per event does not scale
//! with live chat rates. Instead the host rebuilds this index only when
//! plugin availability or activation changes (install, uninstall, enable,
//! disable), and the enrich hot path filters the cached list by event type.

use super::EligibleProcessor;
use crate::services::CapabilityBroker;
use std::collections::BTreeSet;
use tiktools_contracts::event_catalog::{canonical_live_trigger, legacy_live_trigger};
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

/// Collects every processor whose plugin is ready and declares
/// `events.enrich`, sorted in selection order: higher priority first, then
/// deterministically by `(plugin id, processor id)`. The first contributor
/// owns each stable key, so this order is the merge order.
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
            let capability = if descriptor.stage.is_decision() {
                EVENTS_DECIDE
            } else {
                EVENTS_ENRICH
            };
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
    platform: Option<&str>,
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

/// Compile compatibility from the validated manifest, without modifying the
/// signed descriptor or rewriting the observation delivered to a processor.
#[derive(Debug, Clone)]
enum Subscriptions {
    All,
    Topics {
        unscoped: BTreeSet<String>,
        native_only: BTreeSet<&'static str>,
    },
}

impl Subscriptions {
    fn from_manifest(event_types: &[String]) -> Self {
        if event_types.is_empty() {
            return Self::All;
        }
        let mut unscoped = BTreeSet::new();
        let mut native_only = BTreeSet::new();
        for topic in event_types {
            unscoped.insert(topic.clone());
            if let Some(canonical) = canonical_live_trigger(topic) {
                // An installed legacy declaration selects native observations
                // only. An explicit canonical subscription is provider-neutral.
                native_only.insert(canonical);
            }
            if let Some(legacy) = legacy_live_trigger(topic) {
                // Historical and manual inputs may still use legacy topics.
                // Preserve their existing matching with canonical subscribers.
                unscoped.insert(legacy.to_owned());
            }
        }
        native_only.retain(|topic| !unscoped.contains(*topic));
        Self::Topics {
            unscoped,
            native_only,
        }
    }

    fn matches(&self, topic: &str, platform: Option<&str>) -> bool {
        match self {
            Self::All => true,
            Self::Topics {
                unscoped,
                native_only,
            } => {
                unscoped.contains(topic)
                    || (platform == Some(crate::live_platforms::TIKTOK_PROVIDER_ID)
                        && native_only.contains(topic))
            }
        }
    }
}

#[derive(Debug, Clone)]
struct IndexedProcessor {
    processor: EligibleProcessor,
    subscriptions: Subscriptions,
}

/// Cached processor catalog in selection order. Rebuilt on lifecycle changes;
/// [`eligible_for`](Self::eligible_for) is the only hot-path query.
#[derive(Debug, Clone, Default)]
pub(crate) struct ContributionIndex {
    processors: Vec<IndexedProcessor>,
}

impl ContributionIndex {
    pub(crate) fn build(
        plugins: &PluginManager,
        capabilities: &CapabilityBroker,
        ready: impl Fn(&str) -> bool,
    ) -> Self {
        Self {
            processors: collect_indexed_processors(plugins, capabilities, ready)
                .into_iter()
                .map(|processor| IndexedProcessor {
                    subscriptions: Subscriptions::from_manifest(&processor.descriptor.event_types),
                    processor,
                })
                .collect(),
        }
    }

    /// Processors subscribed to `event_type`, in selection order. An empty
    /// `eventTypes` subscription matches every event type. `platform` is the
    /// host-stamped provider of the observation, when the envelope carries it.
    pub(crate) fn eligible_for(
        &self,
        event_type: &str,
        platform: Option<&str>,
    ) -> Vec<EligibleProcessor> {
        self.processors
            .iter()
            .filter(|processor| processor.subscriptions.matches(event_type, platform))
            .map(|processor| processor.processor.clone())
            .collect()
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
