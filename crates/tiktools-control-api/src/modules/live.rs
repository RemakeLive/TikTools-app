use std::sync::Arc;

use schemars::JsonSchema;
use serde::{Deserialize, Serialize};
pub use tiktools_core::control::{LiveChannelsResult, LiveStatus};
pub use tiktools_core::live_monitor::LiveMonitorStatus;
use tiktools_core::AppCore;

use crate::{error::ApiError, modules::Empty, router::ControlRouter};

#[derive(Debug, Clone, Serialize, Deserialize, JsonSchema)]
#[serde(rename_all = "camelCase")]
pub struct LiveConnectParams {
    pub unique_id: String,
    pub session_cookie: String,
    #[serde(default)]
    pub room_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, JsonSchema)]
#[serde(rename_all = "camelCase")]
pub struct LivePickParams {
    pub session_cookie: String,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize, JsonSchema)]
#[serde(rename_all = "camelCase")]
pub struct LiveChannelsParams {
    /// Search hint; trimmed and capped by the host. Defaults to `live`.
    #[serde(default)]
    pub keyword: Option<String>,
    #[serde(default)]
    pub offset: Option<u32>,
    #[serde(default)]
    pub limit: Option<u32>,
    /// Optional signed-in session. Empty uses TikTok's guest session and is
    /// never logged or returned.
    #[serde(default)]
    pub session_cookie: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, JsonSchema)]
#[serde(rename_all = "camelCase")]
pub struct LiveMonitorStartParams {
    pub unique_id: String,
    #[serde(default)]
    pub session_cookie: String,
    #[serde(default)]
    pub poll_interval_seconds: Option<u64>,
}

#[derive(Debug, Clone, Serialize, Deserialize, JsonSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ProviderChannelsParams {
    pub provider_id: String,
    #[serde(default)]
    pub keyword: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, JsonSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ProviderConnectParams {
    pub provider_id: String,
    pub stream: String,
    pub channel: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, JsonSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ProviderDisconnectParams {
    pub provider_id: String,
    pub stream: String,
    /// Optional for legacy callers. UI stops bind to the displayed session.
    #[serde(default)]
    pub expected_session_id: Option<String>,
}

pub fn register(router: &mut ControlRouter) {
    router.register_typed::<Empty, serde_json::Value, _, _>(
        "live.provider.list",
        "List available LIVE providers",
        false,
        |core: Arc<AppCore>, _: Empty| async move {
            // Verifying a rollback target can hash a large executable. Hold
            // the permit in the worker even if the request is cancelled.
            static INVENTORIES: tokio::sync::Semaphore = tokio::sync::Semaphore::const_new(2);
            let permit = INVENTORIES
                .try_acquire()
                .map_err(|_| ApiError::new("unavailable", "provider inventory is busy"))?;
            super::blocking_task("provider inventory", move || {
                let _permit = permit;
                core.list_live_providers()
            })
            .await?
            .map_err(ApiError::internal)
        },
    );
    router.register_typed::<Empty, serde_json::Value, _, _>(
        "live.provider.sessions",
        "List active LIVE provider sessions",
        false,
        |core: Arc<AppCore>, _: Empty| async move {
            core.list_live_provider_sessions()
                .map_err(ApiError::internal)
        },
    );
    router.register_typed::<ProviderChannelsParams, LiveChannelsResult, _, _>(
        "live.provider.channels",
        "Browse a provider's public live directory as a guest without connecting",
        false,
        |core: Arc<AppCore>, params: ProviderChannelsParams| async move {
            core.browse_live_provider(params.provider_id, params.keyword)
                .await
                .map_err(ApiError::from)
        },
    );
    router.register_typed::<ProviderConnectParams, serde_json::Value, _, _>(
        "live.provider.connect",
        "Start an independent provider stream",
        true,
        |core: Arc<AppCore>, params: ProviderConnectParams| async move {
            core.connect_live_provider(params.provider_id, params.stream, params.channel)
                .await
                .map_err(ApiError::from)?;
            Ok::<_, ApiError>(serde_json::json!({"started": true}))
        },
    );
    router.register_typed::<ProviderDisconnectParams, serde_json::Value, _, _>(
        "live.provider.disconnect",
        "Stop an independent provider stream",
        true,
        |core: Arc<AppCore>, params: ProviderDisconnectParams| async move {
            core.disconnect_live_provider_checked(
                &params.provider_id,
                &params.stream,
                params.expected_session_id.as_deref(),
            )
            .map_err(ApiError::from)?;
            Ok::<_, ApiError>(serde_json::json!({"stopping": true}))
        },
    );
    router.register_typed::<LiveMonitorStartParams, LiveMonitorStatus, _, _>(
        "live.monitor.start",
        "Monitors a creator and connects when LIVE",
        true,
        |core: Arc<AppCore>, params: LiveMonitorStartParams| async move {
            core.live_monitor_start(
                params.unique_id,
                params.session_cookie,
                params.poll_interval_seconds,
            )
            .await
            .map_err(ApiError::from)
        },
    );
    router.register_typed::<Empty, LiveMonitorStatus, _, _>(
        "live.monitor.stop", "Stops monitoring and disconnects its LIVE session", true,
        |core: Arc<AppCore>, _: Empty| async move { Ok::<_, ApiError>(core.live_monitor_stop().await) },
    );
    router.register_typed::<Empty, LiveMonitorStatus, _, _>(
        "live.monitor.status",
        "Current native creator monitor state",
        false,
        |core: Arc<AppCore>, _: Empty| async move { Ok::<_, ApiError>(core.live_monitor_status()) },
    );
    router.register_typed::<LiveConnectParams, LiveStatus, _, _>(
        "live.connect",
        "Connects the native TikTok live client",
        true,
        |core: Arc<AppCore>, params: LiveConnectParams| async move {
            core.live_connect(params.unique_id, params.session_cookie, params.room_id)
                .await
                .map_err(ApiError::from)
        },
    );
    router.register_typed::<LivePickParams, LiveStatus, _, _>(
        "live.pick",
        "Connects to the top live room for a session cookie",
        true,
        |core: Arc<AppCore>, params: LivePickParams| async move {
            core.live_pick(params.session_cookie)
                .await
                .map_err(ApiError::from)
        },
    );
    router.register_typed::<Empty, LiveStatus, _, _>(
        "live.disconnect",
        "Disconnects the live client",
        true,
        |core: Arc<AppCore>, _params: Empty| async move {
            Ok::<LiveStatus, ApiError>(core.live_disconnect().await)
        },
    );
    router.register_typed::<Empty, LiveStatus, _, _>(
        "live.status",
        "Live connection status",
        false,
        |core: Arc<AppCore>, _params: Empty| async move {
            Ok::<LiveStatus, ApiError>(core.live_status())
        },
    );
    router.register_typed::<LiveChannelsParams, LiveChannelsResult, _, _>(
        "live.channels",
        "Browses currently live rooms without connecting",
        false,
        |core: Arc<AppCore>, params: LiveChannelsParams| async move {
            core.live_channels(
                params.keyword,
                params.offset,
                params.limit,
                params.session_cookie,
            )
            .await
            .map_err(ApiError::from)
        },
    );
}

#[cfg(test)]
mod provider_policy_tests {
    use super::*;
    use crate::{policy::RemotePolicy, router::ControlRouter};

    #[test]
    fn provider_process_management_denies_remote_callers() {
        let mut router = ControlRouter::new();
        register(&mut router);
        for method in [
            "live.provider.list",
            "live.provider.sessions",
            "live.provider.channels",
            "live.provider.connect",
            "live.provider.disconnect",
        ] {
            assert!(
                matches!(
                    router.get(method).unwrap().remote_policy,
                    RemotePolicy::Deny
                ),
                "{method}"
            );
        }
    }
}
