//! Processor fan-out execution with bounded concurrency.
//!
//! Each event runs at most [`MAX_CONCURRENT_PROCESSORS`](super::MAX_CONCURRENT_PROCESSORS)
//! calls, and all events together share the global slot semaphore so overlapping
//! live bursts cannot spawn an unbounded backlog of plugin calls.

use std::{
    collections::BTreeMap,
    sync::{Arc, Mutex},
    time::{Duration, Instant},
};

use super::{
    state::{
        processor_retry_allowed, record_processor_failure, record_processor_metrics,
        record_processor_success,
    },
    EligibleProcessor, ProcessorError, ProcessorKey, ProcessorMetrics, ProcessorOutcome,
    ProcessorTestOutcome, TimedEnrichment, MAX_CONCURRENT_PROCESSORS, MAX_PROCESSOR_EVENT_BYTES,
};
use crate::{
    plugin_invoker::{InvokeError, PluginInvoker},
    services::CapabilityBroker,
    PluginHealth,
};
use serde_json::Value;
use tiktools_plugin_api::manifest::PluginProcessorDescriptor;
use tokio::sync::Semaphore;

/// Resolves a descriptor's declared input paths against one event into
/// `role -> value`, using the same `event.*` path language as filters and
/// templates. Unresolvable paths resolve to null so the processor sees
/// exactly what the host resolved, nothing more.
pub(crate) fn resolve_processor_inputs(
    descriptor: &PluginProcessorDescriptor,
    event: &Value,
) -> BTreeMap<String, Value> {
    let mut inputs = BTreeMap::new();
    for input in &descriptor.inputs {
        let value = crate::services::read_event_path(event, &input.path)
            .cloned()
            .unwrap_or(Value::Null);
        inputs.insert(input.role.clone(), value);
    }
    inputs
}

/// Executes eligible processors with bounded concurrency and returns their
/// outcomes in deterministic processor order. Health and metrics mutate here
/// in the awaiting task so concurrent plugin calls never contend on them.
/// Events that arrive while every global slot is occupied fail open with
/// [`ProcessorError::Overloaded`] instead of queueing behind the burst.
pub(crate) async fn execute_processors(
    invoker: &PluginInvoker,
    health: &Mutex<BTreeMap<ProcessorKey, PluginHealth>>,
    metrics: &Mutex<BTreeMap<ProcessorKey, ProcessorMetrics>>,
    slots: &Arc<Semaphore>,
    load_settings: impl Fn(&str) -> Value,
    eligible: Vec<EligibleProcessor>,
    event: &Value,
) -> Vec<ProcessorOutcome> {
    let mut tasks = tokio::task::JoinSet::new();
    let mut outcomes = Vec::with_capacity(eligible.len());
    for (index, processor) in eligible.into_iter().enumerate() {
        let key = ProcessorKey::of(&processor);
        if !processor_retry_allowed(health, &key) {
            // Health and metrics record once below with the other outcomes.
            outcomes.push((
                index,
                processor.plugin_id,
                processor.processor_id,
                Err(ProcessorError::CircuitOpen),
            ));
            continue;
        }
        let permit = match slots.clone().try_acquire_owned() {
            Ok(permit) => permit,
            Err(_) => {
                outcomes.push((
                    index,
                    processor.plugin_id,
                    processor.processor_id,
                    Err(ProcessorError::Overloaded),
                ));
                continue;
            }
        };
        let invoker = invoker.clone();
        let event = event.clone();
        let settings = load_settings(&processor.plugin_id);
        tasks.spawn(async move {
            let _permit = permit;
            let deadline = processor.descriptor.timeout();
            let outcome =
                call_processor_once(&invoker, &processor, &event, settings, deadline).await;
            (index, processor.plugin_id, processor.processor_id, outcome)
        });
        if tasks.len() >= MAX_CONCURRENT_PROCESSORS {
            if let Some(Ok(outcome)) = tasks.join_next().await {
                outcomes.push(outcome);
            }
        }
    }
    while let Some(joined) = tasks.join_next().await {
        if let Ok(outcome) = joined {
            outcomes.push(outcome);
        }
    }
    outcomes.sort_by_key(|outcome| outcome.0);
    for (_, plugin_id, processor_id, outcome) in &outcomes {
        let key = ProcessorKey::new(plugin_id, processor_id);
        let duration_ms = match outcome {
            Ok(enrichment) => enrichment.duration_ms,
            Err(_) => 0,
        };
        record_processor_metrics(metrics, &key, outcome, duration_ms);
        match outcome {
            Ok(_) => record_processor_success(health, &key),
            // Circuit-open skips must not extend the backoff they observe,
            // and host-side overload — including a call shed from the
            // loader queue before execution started — is backpressure,
            // not plugin failure. Queue timeouts are counted in metrics
            // (see `record_processor_metrics`) instead of logged here.
            Err(
                ProcessorError::CircuitOpen
                | ProcessorError::Overloaded
                | ProcessorError::QueueTimeout,
            ) => {}
            Err(error) => record_processor_failure(health, &key, error.to_string()),
        }
    }
    outcomes
}

/// Shared runtime dependencies for sequential decision middleware. Grouping
/// these references keeps the execution signature explicit without widening
/// plugin authority or hiding mutable event state inside the context.
pub(crate) struct DecisionExecutionContext<'a> {
    pub(crate) invoker: &'a PluginInvoker,
    pub(crate) health: &'a Mutex<BTreeMap<ProcessorKey, PluginHealth>>,
    pub(crate) metrics: &'a Mutex<BTreeMap<ProcessorKey, ProcessorMetrics>>,
    pub(crate) slots: &'a Arc<Semaphore>,
}

/// Executes decision-stage processors sequentially. Unlike evidence fan-out,
/// each decision processor receives the event after all previous evidence and
/// decisions have merged, so a decider can consume the evidence it depends on.
/// The processor still cannot execute effects: its typed decision is only a
/// proposal for the host enforcement layer.
pub(crate) async fn execute_decision_processors(
    context: DecisionExecutionContext<'_>,
    load_settings: impl Fn(&str) -> Value,
    quarantined: impl Fn(&str) -> bool,
    eligible: Vec<EligibleProcessor>,
    event: &mut Value,
) -> Vec<ProcessorOutcome> {
    let DecisionExecutionContext {
        invoker,
        health,
        metrics,
        slots,
    } = context;
    let mut outcomes = Vec::with_capacity(eligible.len());
    for (index, processor) in eligible.into_iter().enumerate() {
        let key = ProcessorKey::of(&processor);
        let outcome = if !processor_retry_allowed(health, &key) {
            Err(ProcessorError::CircuitOpen)
        } else {
            match slots.clone().try_acquire_owned() {
                Ok(permit) => {
                    let _permit = permit;
                    let deadline = processor.descriptor.timeout();
                    let settings = load_settings(&processor.plugin_id);
                    call_processor_once(invoker, &processor, event, settings, deadline).await
                }
                Err(_) => Err(ProcessorError::Overloaded),
            }
        };
        let outcome = (index, processor.plugin_id, processor.processor_id, outcome);
        // Decision processors may also contribute explanatory annotations or
        // views. Merge each successful/failed outcome before the next decider
        // so ordering is real middleware ordering rather than parallel fan-out.
        // A result from an instance quarantined while its call was pending is
        // still recorded in health/metrics, but never enters the event.
        if !quarantined(&outcome.1) {
            *event = super::merge::merge_decision_processor_outcome(event.clone(), &outcome);
            // Typed decisions are host-owned data, not annotations. Add and
            // reduce each valid decision immediately so the next sequential
            // decider can inspect the actual operative state. Reduction is
            // target-aware: final manual rules outrank plugin proposals only
            // for the targets they cover, while independent target-specific
            // decisions coexist instead of erasing one another.
            if let Ok(enrichment) = &outcome.3 {
                if let Some(candidate) = enrichment.result.decision.clone().and_then(|decision| {
                    crate::decision_engine::stamp_processor_decision(
                        decision, &outcome.1, &outcome.2,
                    )
                }) {
                    crate::decision_engine::extend_event_decisions(event, [candidate]);
                }
            }
        }
        outcomes.push(outcome);
    }
    for (_, plugin_id, processor_id, outcome) in &outcomes {
        let key = ProcessorKey::new(plugin_id, processor_id);
        let duration_ms = match outcome {
            Ok(enrichment) => enrichment.duration_ms,
            Err(_) => 0,
        };
        record_processor_metrics(metrics, &key, outcome, duration_ms);
        match outcome {
            Ok(_) => record_processor_success(health, &key),
            Err(
                ProcessorError::CircuitOpen
                | ProcessorError::Overloaded
                | ProcessorError::QueueTimeout,
            ) => {}
            Err(error) => record_processor_failure(health, &key, error.to_string()),
        }
    }
    outcomes
}

async fn call_processor_once(
    invoker: &PluginInvoker,
    processor: &EligibleProcessor,
    event: &Value,
    settings: Value,
    deadline: Duration,
) -> Result<TimedEnrichment, ProcessorError> {
    let plugin_id = processor.plugin_id.as_str();
    let processor_id = processor.processor_id.as_str();
    let inputs = resolve_processor_inputs(&processor.descriptor, event);
    let request = serde_json::to_value(tiktools_plugin_sdk::PluginCall::enrich(
        tiktools_plugin_sdk::EventEnrichmentRequest::new(processor_id, event.clone())
            .settings(settings)
            .inputs(inputs),
    ))
    .map_err(|error| {
        ProcessorError::PluginError(format!("could not encode enrich call: {error}"))
    })?;
    if serde_json::to_vec(&request)
        .map(|bytes| bytes.len() > MAX_PROCESSOR_EVENT_BYTES)
        .unwrap_or(true)
    {
        return Err(ProcessorError::InputTooLarge);
    }
    let started = Instant::now();
    let response =
        invoker
            .call(plugin_id, &request, deadline)
            .await
            .map_err(|error| match error {
                InvokeError::Timeout => ProcessorError::Timeout,
                InvokeError::QueueTimeout => ProcessorError::QueueTimeout,
                InvokeError::Unavailable(reason) => ProcessorError::Unavailable(reason),
                InvokeError::Plugin(reason) => ProcessorError::PluginError(reason),
            })?;
    let duration_ms = started.elapsed().as_millis().min(u64::MAX as u128) as u64;
    let result = tiktools_plugin_sdk::decode_enrichment_result(response)
        .map_err(|error| ProcessorError::InvalidResponse(error.to_string()))?;
    tracing::debug!(
        processor = %processor_id,
        plugin = %plugin_id,
        duration_ms,
        annotations = result.annotations.len(),
        views = result.views.len(),
        "processor enriched event"
    );
    for line in result.logs.iter().take(4) {
        tracing::trace!(processor = %processor_id, plugin = %plugin_id, "{line}");
    }
    Ok(TimedEnrichment {
        result,
        duration_ms,
    })
}

/// Where one processor run records its outcome.
#[derive(Clone, Copy)]
pub(crate) struct ProcessorTelemetry<'a> {
    pub(crate) health: &'a Mutex<BTreeMap<ProcessorKey, PluginHealth>>,
    pub(crate) metrics: &'a Mutex<BTreeMap<ProcessorKey, ProcessorMetrics>>,
}

/// The processor to probe and the caller-supplied event to probe it with.
pub(crate) struct ProcessorTestRequest<'a> {
    pub(crate) plugin_id: &'a str,
    pub(crate) processor_id: &'a str,
    pub(crate) event: Value,
}

/// A manual probe bypasses the live index, but a LIVE sample must still
/// respect the signed subscription. Leave custom diagnostic payloads alone.
fn prepare_preview(
    descriptor: &PluginProcessorDescriptor,
    event: &mut Value,
) -> Result<(), &'static str> {
    use crate::automation_runtime::{
        normalize_owner_live_preview, samples::sample_automation_event,
    };
    use crate::live_events::DispatchTopic;
    use tiktools_contracts::event_catalog::{is_canonical_live_trigger, payload_topic};

    let topics = &descriptor.event_types;
    // The CLI uses an empty object when the operator omits the sample.
    if event.as_object().is_some_and(|object| object.is_empty()) {
        let first = topics.first().map_or("live.chat", String::as_str);
        let canonical = payload_topic(first);
        if is_canonical_live_trigger(canonical) {
            let generic = topics.iter().any(|name| name == canonical);
            *event = sample_automation_event(if generic { canonical } else { first });
        }
    }
    normalize_owner_live_preview(event)?;
    let Some(topic) = event.get("type").and_then(Value::as_str) else {
        return Ok(());
    };
    if !is_canonical_live_trigger(topic) {
        return Ok(());
    }
    let input = DispatchTopic::current(topic, event.get("platform"));
    if !topics.is_empty() && !topics.iter().any(|saved| input.matches(saved)) {
        return Err("The LIVE event or provider does not match this processor's subscriptions.");
    }
    // Evidence runs on raw input. Decision processors can inspect the
    // evidence supplied by the operator, just as they do after enrichment.
    if descriptor.stage.is_evidence() {
        crate::decision_engine::strip_host_intel(event);
    }
    crate::live_events::refresh_preview_chat(event);
    Ok(())
}

/// A refused probe never invokes guest code. Treating it as a failure
/// could leave the processor in backoff when the owner re-enables it.
fn rejected(error: impl ToString) -> ProcessorTestOutcome {
    ProcessorTestOutcome {
        ok: false,
        duration_ms: 0,
        result: Value::Null,
        error: Some(error.to_string()),
    }
}

/// Runs one processor against a caller-supplied event for preview and
/// diagnostics. The circuit gate and the global slot bound are bypassed so an
/// operator can probe recovery, but the outcome still feeds health and metrics.
pub(crate) async fn run_single_processor(
    invoker: &PluginInvoker,
    capabilities: &CapabilityBroker,
    telemetry: ProcessorTelemetry<'_>,
    ready: impl Fn(&str) -> bool,
    load_settings: impl Fn(&str) -> Value,
    request: ProcessorTestRequest<'_>,
) -> ProcessorTestOutcome {
    let ProcessorTelemetry { health, metrics } = telemetry;
    let ProcessorTestRequest {
        plugin_id,
        processor_id,
        mut event,
    } = request;
    let Some(plugin) = invoker.plugins().get(plugin_id) else {
        return rejected(ProcessorError::Unavailable(format!(
            "plugin `{plugin_id}` is not installed"
        )));
    };
    if !ready(plugin_id) {
        return rejected(ProcessorError::Unavailable(format!(
            "plugin `{plugin_id}` is not installed, enabled, or available"
        )));
    }
    let Some(descriptor) = super::declared_processors(&plugin.manifest)
        .into_iter()
        .find(|descriptor| descriptor.id == processor_id)
    else {
        return rejected(ProcessorError::Unavailable(format!(
            "processor `{processor_id}` is not declared by plugin `{plugin_id}`"
        )));
    };
    let capability = super::index::required_capability(&descriptor);
    if let Err(error) = capabilities.require_capability(&plugin.manifest, capability) {
        return rejected(ProcessorError::CapabilityDenied(error.to_string()));
    }
    if !event.is_object() {
        return rejected(ProcessorError::InvalidResponse(
            "test event must be a JSON object".to_owned(),
        ));
    }
    if let Err(reason) = prepare_preview(&descriptor, &mut event) {
        return rejected(reason);
    }
    let deadline = descriptor.timeout();
    let processor = EligibleProcessor {
        plugin_id: plugin_id.to_owned(),
        processor_id: processor_id.to_owned(),
        descriptor,
    };
    let started = Instant::now();
    let outcome = call_processor_once(
        invoker,
        &processor,
        &event,
        load_settings(plugin_id),
        deadline,
    )
    .await;
    if let Err(ProcessorError::InputTooLarge) = outcome {
        return rejected(ProcessorError::InputTooLarge);
    }
    let (ok, duration_ms, result, error) = match &outcome {
        Ok(enrichment) => (
            true,
            enrichment.duration_ms,
            serde_json::to_value(&enrichment.result).unwrap_or(Value::Null),
            None,
        ),
        // Report the time actually spent: a cold-start timeout waited the
        // full grace budget, and "took 0 ms" hides that from the operator.
        Err(error) => (
            false,
            started.elapsed().as_millis().min(u64::MAX as u128) as u64,
            Value::Null,
            Some(error.to_string()),
        ),
    };
    let key = ProcessorKey::new(plugin_id, processor_id);
    record_processor_metrics(metrics, &key, &outcome, duration_ms);
    match &outcome {
        Ok(_) => record_processor_success(health, &key),
        // Same shedding semantics as the live path: a queue timeout never
        // started the plugin, so a preview must not trip its circuit.
        Err(ProcessorError::QueueTimeout) => {}
        Err(error) => record_processor_failure(health, &key, error.to_string()),
    }
    ProcessorTestOutcome {
        ok,
        duration_ms,
        result,
        error,
    }
}

#[cfg(test)]
mod preview_tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn default_probes_follow_the_first_subscription_and_the_live_index_scope() {
        for topic in tiktools_contracts::event_catalog::EVENTS {
            let Some(old) = topic.legacy_id else { continue };
            for (names, native_only) in [
                (vec![old], true),
                (vec![old, topic.id], false),
                (vec![topic.id, old], false),
            ] {
                let descriptor = serde_json::from_value(json!({
                    "id":"sample.preview", "title":{"default":"Sample"}, "eventTypes":names
                }))
                .unwrap();
                let mut event = json!({});
                prepare_preview(&descriptor, &mut event).unwrap();
                assert_eq!(event["type"], topic.id);
                assert_eq!(event.get("platform").is_some(), native_only);
                assert!(event["data"].is_object());
            }
        }
    }

    #[test]
    fn historical_probes_check_stamps_before_parsing_command_fields() {
        let legacy = tiktools_contracts::event_catalog::legacy_live_trigger("live.chat").unwrap();
        let native = crate::live_platforms::TIKTOK_PROVIDER_ID;
        let descriptor = serde_json::from_value(json!({
            "id":"sample.preview", "title":{"default":"Sample"}, "eventTypes":[legacy]
        }))
        .unwrap();
        let original = json!({
            "type":legacy, "data":{"comment":"!Play Orion", "command":"stale"}, "intel":{}
        });
        for stamp in [json!(native), Value::Null] {
            let mut event = original.clone();
            event["platform"] = stamp;
            prepare_preview(&descriptor, &mut event).unwrap();
            assert_eq!(event["type"], "live.chat");
            assert_eq!(event["platform"], native);
            assert_eq!(event["data"]["command"], "play");
            assert!(event.get("intel").is_none());
        }
        for stamp in [json!("other.provider"), json!(false), json!({"id":native})] {
            let mut event = original.clone();
            event["platform"] = stamp;
            assert!(prepare_preview(&descriptor, &mut event).is_err());
            assert_eq!(event["type"], legacy);
            assert_eq!(event["data"]["command"], "stale");
        }
    }

    #[test]
    fn manual_live_probes_recompute_commands_and_keep_evidence_only_for_decisions() {
        for stage in ["evidence", "decision"] {
            let descriptor = serde_json::from_value(json!({
                "id":"sample.preview", "title":{"default":"Sample"}, "stage":stage
            }))
            .unwrap();
            let mut event = json!({
                "type":"live.chat", "data":{"comment":"!Play Orion", "command":"stale"},
                "intel":{"comment":{"language":"en"}}
            });
            prepare_preview(&descriptor, &mut event).unwrap();
            assert_eq!(event["data"]["command"], "play");
            assert_eq!(event["data"]["args"], "Orion");
            assert_eq!(event.get("intel").is_some(), stage == "decision");

            let original = json!({"type":"sample.custom", "data":{"command":"custom"}, "intel":{}});
            let mut custom = original.clone();
            prepare_preview(&descriptor, &mut custom).unwrap();
            assert_eq!(custom, original);
        }
    }
}
