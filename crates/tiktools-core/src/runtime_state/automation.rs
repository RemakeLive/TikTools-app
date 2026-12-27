//! Automation runtime-state operations: sequence numbers, last-event
//! memory, and the context projection consumed by panels and test previews.

use crate::helpers::{now_millis, plugin_owner};
use crate::ipc::messages::HostMessage;
use crate::services::AutomationService;
use crate::{recover_rwlock_read, recover_rwlock_write, AppCore, AutomationEvent};
use serde_json::{json, Value};
use std::{
    collections::BTreeMap,
    sync::{atomic::Ordering, Arc},
};
use tiktools_contracts::event_catalog::payload_topic;

/// The latest event and the per-topic entry share the same private context
/// and timestamp. A concurrent publication cannot tear a preview in two.
pub(crate) struct Capture {
    pub(crate) envelope: AutomationEvent,
    captured_at: u64,
}

#[derive(Default)]
pub(crate) struct Observations {
    pub(crate) latest: Option<Arc<Capture>>,
    by_topic: BTreeMap<String, Arc<Capture>>,
}

impl Observations {
    pub(crate) fn record(&mut self, envelope: AutomationEvent) -> Arc<Capture> {
        let capture = Arc::new(Capture {
            envelope,
            captured_at: now_millis(),
        });
        if let Some(topic) = capture
            .envelope
            .payload()
            .get("type")
            .and_then(Value::as_str)
        {
            self.by_topic.insert(topic.to_owned(), Arc::clone(&capture));
        }
        self.latest = Some(Arc::clone(&capture));
        capture
    }

    fn owner_capture(&self, trigger: Option<&str>) -> Option<Arc<Capture>> {
        let capture = match trigger {
            Some(name) => {
                let key = payload_topic(name);
                let capture = self.by_topic.get(key)?;
                // A saved native rule must never replay a foreign or unstamped canonical event.
                if key != name
                    && !AutomationService::trigger_matches_input(
                        name,
                        key,
                        capture.envelope.payload().get("platform"),
                    )
                {
                    return None;
                }
                capture
            }
            None => self.latest.as_ref()?,
        };
        capture
            .envelope
            .context()
            .is_owner()
            .then(|| Arc::clone(capture))
    }
}

impl AppCore {
    pub(crate) fn next_sequence(&self) -> u64 {
        self.automation_state
            .sequence
            .fetch_add(1, Ordering::AcqRel)
            + 1
    }

    pub(crate) fn remember_automation_event(&self, envelope: &AutomationEvent) {
        // Remembered values later feed Owner previews and native plugin polls.
        // Keep the private context and reject unsupported scoped writes rather
        // than leaving a raw payload that those consumers could elevate.
        if self.execution_context_guard(envelope.context()).is_err() {
            return;
        }
        // Only the Owner preview copy gets the canonical spelling. Keep
        // the original delivery envelope and its authority intact.
        let (mut preview, context) = envelope.clone().into_parts();
        if crate::automation_runtime::normalize_owner_live_preview(&mut preview).is_err() {
            return;
        }
        let capture = recover_rwlock_write(
            &self.automation_state.observations,
            "automation observations",
        )
        .record(AutomationEvent::new(preview, context));
        let event = capture.envelope.payload();
        if let Some(event_type) = event.get("type").and_then(Value::as_str) {
            // Any `<namespace>.status` plugin event carries listener health:
            // publish it on the generic status topic. The legacy
            // `hotkey-status` push stays as a compatibility path.
            if event_type.ends_with(".status") {
                if let Some(plugin_id) = plugin_owner(event) {
                    self.events
                        .publish_domain(crate::events::DomainEvent::PluginStatus {
                            plugin_id,
                            status: event.get("data").cloned().unwrap_or_else(|| json!({})),
                        });
                }
            }
            if event_type == "hotkey.status" {
                self.emit(HostMessage::HotkeyStatus {
                    status: event.get("data").cloned().unwrap_or_else(|| json!({})),
                });
            }
        }
        // DomainEvent delivery happens up front in `publish_live_domain_event`
        // (before automation slots), never here, so saturation cannot drop
        // control/UI events.
        let now = now_millis();
        let last = self
            .automation_state
            .last_context_emit_at
            .load(std::sync::atomic::Ordering::Acquire);
        if self.emitter.wants_automation_context_updates()
            && (last == 0 || now.saturating_sub(last) >= 100)
            && self
                .automation_state
                .last_context_emit_at
                .compare_exchange(
                    last,
                    now,
                    std::sync::atomic::Ordering::AcqRel,
                    std::sync::atomic::Ordering::Acquire,
                )
                .is_ok()
        {
            self.emit(HostMessage::AutomationContext {
                event: Some(event.clone()),
                captured_at: Some(capture.captured_at),
            });
        }
    }

    fn owner_context(&self, trigger: Option<&str>) -> (Option<Value>, Option<u64>) {
        let capture = recover_rwlock_read(
            &self.automation_state.observations,
            "automation observations",
        )
        .owner_capture(trigger);
        match capture {
            Some(capture) => (
                Some(capture.envelope.payload().clone()),
                Some(capture.captured_at),
            ),
            None => (None, None),
        }
    }

    /// Last automation event observed, for context panels and test previews.
    pub fn automation_context(&self) -> (Option<Value>, Option<u64>) {
        self.owner_context(None)
    }

    pub(crate) fn last_event_for(&self, event_type: &str) -> Option<Value> {
        self.automation_context_for(event_type).0
    }

    /// The same provider-checked observation used by manual replay.
    pub fn automation_context_for(&self, event_type: &str) -> (Option<Value>, Option<u64>) {
        self.owner_context(Some(event_type))
    }
}
