//! Descriptors for the native metrics currently emitted by the ingress adapter.
use schemars::JsonSchema;
use serde::{Deserialize, Serialize};

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
#[serde(rename_all = "camelCase")]
pub struct MetricDescriptor {
    pub source: String,
    pub metric: String,
    pub description: String,
    pub unit: String,
}

/// These describe accepted increments, not TikTok's room cumulative totals.
pub fn descriptors() -> Vec<MetricDescriptor> {
    [
        (
            "competition.vote",
            "event.count",
            "Durable command votes assigned to an option",
            "votes",
        ),
        (
            "live.like",
            "like.count",
            "Accepted like packet count delta",
            "likes",
        ),
        (
            "live.like",
            "event.count",
            "Accepted like packets",
            "packets",
        ),
        (
            "live.gift",
            "gift.count",
            "Accepted incremental gift quantity",
            "gifts",
        ),
        (
            "live.gift",
            "gift.diamonds",
            "Accepted incremental known diamond value",
            "diamonds",
        ),
        (
            "live.gift",
            "event.count",
            "Gift packets with a positive accepted increment",
            "packets",
        ),
        (
            "live.share",
            "share.count",
            "Classified individual share occurrences",
            "shares",
        ),
        (
            "live.share",
            "event.count",
            "Classified individual share occurrences",
            "events",
        ),
        (
            "live.follow",
            "event.count",
            "Classified follow occurrences",
            "events",
        ),
        (
            "live.social",
            "event.count",
            "Other or unknown social events",
            "events",
        ),
        (
            "live.chat",
            "event.count",
            "Accepted chat and emote-only events",
            "events",
        ),
        (
            "points.awarded",
            "points.delta",
            "Whole points granted by committed LIVE awards",
            "points",
        ),
        (
            "plugin.event",
            "event.count",
            "Plugin-reported ranking contributions (rankings.contribute)",
            "events",
        ),
        (
            "plugin.event",
            "value",
            "Plugin-reported integer contribution value (rankings.contribute)",
            "units",
        ),
        (
            "live.join",
            "event.count",
            "Accepted member join events",
            "events",
        ),
    ]
    .into_iter()
    .map(|(source, metric, description, unit)| MetricDescriptor {
        source: source.into(),
        metric: metric.into(),
        description: description.into(),
        unit: unit.into(),
    })
    .collect()
}
