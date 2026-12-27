//! Live connection lifecycle and live status operations.

#[cfg(feature = "provider-runtime")]
use super::check_session_cookie_len;
use super::OperationError;
#[cfg(feature = "provider-runtime")]
use crate::helpers::clean_unique_id;
#[cfg(not(feature = "persistence"))]
use crate::helpers::LiveContext;
#[cfg(feature = "provider-runtime")]
use crate::ConnectRequest;
use crate::{recover_rwlock_read, AppCore};
use serde::Deserialize;
use serde::Serialize;
use std::sync::Arc;

#[derive(Debug, Clone, Serialize, Deserialize, schemars::JsonSchema)]
#[serde(rename_all = "camelCase")]
pub struct LiveStatus {
    pub connected: bool,
    pub unique_id: Option<String>,
    pub room_id: Option<String>,
    pub connection_id: Option<String>,
    pub native: bool,
}

/// One currently-live room returned by TikTok's browser-free live search.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, schemars::JsonSchema)]
#[serde(rename_all = "camelCase")]
pub struct LiveChannel {
    pub unique_id: String,
    /// Kept a string on purpose: TikTok room ids exceed the JavaScript safe
    /// integer range and would be corrupted by a JSON number.
    pub room_id: String,
    pub nickname: String,
    pub title: String,
    pub viewers: u64,
}

/// A bounded page of live rooms. `nextOffset` is absent when the page was
/// empty; an empty page is not proof that nobody is broadcasting.
#[derive(Debug, Clone, Serialize, Deserialize, schemars::JsonSchema)]
#[serde(rename_all = "camelCase")]
pub struct LiveChannelsResult {
    pub rooms: Vec<LiveChannel>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub next_offset: Option<u32>,
    pub fetched_at: u64,
    pub source: String,
}

/// Source marker for [`LiveChannelsResult`]; never a claim about TikTok as a whole.
#[cfg(feature = "provider-runtime")]
pub const LIVE_SEARCH_SOURCE: &str = "tiktok-live-search";

#[cfg(any(test, feature = "provider-runtime"))]
const LIVE_CHANNELS_KEYWORD_FALLBACK: &str = "live";
#[cfg(any(test, feature = "provider-runtime"))]
const LIVE_CHANNELS_KEYWORD_MAX: usize = 64;
#[cfg(feature = "provider-runtime")]
const LIVE_CHANNELS_OFFSET_MAX: u32 = 10_000;
#[cfg(feature = "provider-runtime")]
const TIKTOK_SEARCH_PAGE_SIZE: u32 = 20;
#[cfg(feature = "provider-runtime")]
const LIVE_CHANNELS_LIMIT_MAX: u32 = 50;

#[cfg(feature = "provider-runtime")]
impl LiveChannelsResult {
    // TikTok Browse sorts each group of twenty rooms by viewer count.
    // Moving the upstream offset by a smaller client limit would re-sort a
    // different group and could return the same top room repeatedly.
    fn page_start(offset: u32) -> u32 {
        offset - offset % TIKTOK_SEARCH_PAGE_SIZE
    }

    fn from_page(
        page: Vec<tiktools_provider_host::discovery::LiveRoom>,
        offset: u32,
        limit: u32,
    ) -> Self {
        let start = Self::page_start(offset);
        let skip = (offset - start) as usize;
        let page_len = page.len();
        let rooms: Vec<_> = page
            .into_iter()
            .skip(skip)
            .take(limit as usize)
            .map(|room| LiveChannel {
                unique_id: room.unique_id,
                room_id: room.room_id,
                nickname: room.nickname,
                title: room.title,
                viewers: room.viewers,
            })
            .collect();
        // The provider can filter out entries that are no longer live.
        let next = if skip + rooms.len() < page_len {
            offset + rooms.len() as u32
        } else {
            start + TIKTOK_SEARCH_PAGE_SIZE
        };
        let next_offset = (!rooms.is_empty())
            .then_some(next)
            .filter(|next| *next <= LIVE_CHANNELS_OFFSET_MAX);
        Self {
            rooms,
            next_offset,
            fetched_at: now_millis(),
            source: LIVE_SEARCH_SOURCE.to_owned(),
        }
    }
}

/// Trim an optional keyword, fall back to `live` when empty, and cap its
/// length. This is a browse hint, not an identity: an over-long value is
/// truncated rather than rejected.
#[cfg(any(test, feature = "provider-runtime"))]
fn normalize_live_keyword(keyword: Option<String>) -> String {
    let trimmed = keyword.unwrap_or_default();
    let trimmed = trimmed.trim();
    if trimmed.is_empty() {
        return LIVE_CHANNELS_KEYWORD_FALLBACK.to_owned();
    }
    trimmed.chars().take(LIVE_CHANNELS_KEYWORD_MAX).collect()
}

#[cfg(feature = "provider-runtime")]
fn now_millis() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|elapsed| elapsed.as_millis() as u64)
        .unwrap_or_default()
}

/// Map a classified discovery failure onto the control-plane error codes the
/// UI branches on: sign in, slow down, retry, or give up.
#[cfg(feature = "provider-runtime")]
fn discovery_failure(error: tiktools_provider_host::discovery::DiscoveryFailure) -> OperationError {
    use tiktools_provider_host::discovery::DiscoveryFailureKind as Kind;
    let code = match error.kind {
        Kind::AuthRequired => "unauthenticated",
        Kind::RateLimited => "rate_limited",
        Kind::Transport => "timeout",
        Kind::InvalidResponse => "invalid_response",
        Kind::Refused | Kind::HostUnavailable => "unavailable",
    };
    OperationError {
        code,
        message: error.message,
        data: None,
    }
}

/// Map native connection failures onto stable control-plane codes. The UI can
/// branch on the code while the message remains suitable for display.
#[cfg(feature = "provider-runtime")]
fn live_failure(error: tiktools_provider_host::ProviderError) -> OperationError {
    use tiktools_provider_host::ProviderError as Error;
    let code = match error {
        Error::InvalidCreator => "invalid_params",
        Error::EmptySession | Error::SessionExpired => "unauthenticated",
        Error::ChallengeRequired => "challenge_required",
        Error::CreatorOffline => "creator_offline",
        Error::CreatorNotFound => "not_found",
        Error::RateLimited { .. } => "rate_limited",
        Error::RetryableTransport(_) => "timeout",
        _ => "unavailable",
    };
    OperationError {
        code,
        message: error.to_string(),
        data: None,
    }
}

impl AppCore {
    // ------------------------------------------------------------------
    // Live.
    // ------------------------------------------------------------------

    pub fn live_status(&self) -> LiveStatus {
        let connected = self.live.is_connected();
        #[cfg(feature = "provider-runtime")]
        let native = true;
        #[cfg(not(feature = "provider-runtime"))]
        let native = false;
        #[cfg(feature = "persistence")]
        let context = recover_rwlock_read(&self.connection_context, "connection context").clone();
        #[cfg(not(feature = "persistence"))]
        let context: Option<LiveContext> =
            recover_rwlock_read(&self.connection_context, "connection context").clone();
        #[cfg(feature = "provider-runtime")]
        let context = context.filter(|context| {
            context.connection_id
                == format!("connection-{}", self.live.connection_snapshot().generation)
        });
        LiveStatus {
            connected,
            unique_id: context.as_ref().map(|context| context.unique_id.clone()),
            room_id: context.as_ref().map(|context| context.room_id.clone()),
            connection_id: context.map(|context| context.connection_id),
            native,
        }
    }

    /// Verify the exact LIVE status returned to a creator-restricted remote
    /// caller against native discovery, generation and current context.
    /// Display-only fallback labels are never remote authorization evidence.
    pub fn live_status_matches_verified_scope(
        &self,
        unique_id: &str,
        room_id: &str,
        connection_id: &str,
    ) -> bool {
        #[cfg(feature = "provider-runtime")]
        {
            let before = self.live.connection_snapshot();
            let generation = before.generation;
            let context = recover_rwlock_read(&self.connection_context, "connection context");
            let verified = before.state == tiktools_provider_host::ConnectionState::Connected
                && context.as_ref().is_some_and(|context| {
                    context.creator_verified
                        && context.unique_id == unique_id
                        && context.room_id == room_id
                        && context.connection_id == connection_id
                        && context.connection_id == format!("connection-{generation}")
                        && self
                            .events
                            .is_verified_live_generation(generation, unique_id)
                });
            drop(context);
            let after = self.live.connection_snapshot();
            verified
                && after.generation == generation
                && after.state == tiktools_provider_host::ConnectionState::Connected
        }
        #[cfg(not(feature = "provider-runtime"))]
        {
            let _ = (unique_id, room_id, connection_id);
            false
        }
    }

    #[cfg(feature = "provider-runtime")]
    pub async fn live_connect(
        self: &Arc<Self>,
        unique_id: String,
        session_cookie: String,
        room_id: Option<String>,
    ) -> Result<LiveStatus, OperationError> {
        let _operation = self.live_monitor.operation.lock().await;
        self.stop_live_monitor().await;
        drop(_operation);
        self.live_connect_monitored(unique_id, session_cookie, room_id)
            .await
    }

    #[cfg(feature = "provider-runtime")]
    pub(crate) async fn live_connect_monitored(
        self: &Arc<Self>,
        unique_id: String,
        session_cookie: String,
        room_id: Option<String>,
    ) -> Result<LiveStatus, OperationError> {
        let unique_id = clean_unique_id(&unique_id)
            .ok_or_else(|| OperationError::invalid("uniqueId must not be empty"))?;
        check_session_cookie_len(&session_cookie)?;
        if room_id.as_ref().is_some_and(|room| room.len() > 64) {
            return Err(OperationError::invalid("roomId is too long (max 64)"));
        }
        self.start_live_event_pump();
        let (generation, info) = self
            .live
            .connect_generation(ConnectRequest {
                unique_id,
                session_cookie,
                room_id,
            })
            .await
            .map_err(live_failure)?;
        // The ordered transport event worker publishes lifecycle topics.
        // Return the connection values directly even if persistence/UI
        // initialization is still queued; it must not duplicate topics.
        let snapshot = self.live.connection_snapshot();
        if !self.live.is_connected() || snapshot.generation != generation {
            return Ok(self.live_status());
        }
        Ok(LiveStatus {
            connected: true,
            unique_id: Some(info.unique_id),
            room_id: Some(info.room_id),
            connection_id: Some(format!("connection-{}", generation)),
            native: true,
        })
    }

    #[cfg(not(feature = "provider-runtime"))]
    pub async fn live_connect(
        self: &Arc<Self>,
        _unique_id: String,
        _session_cookie: String,
        _room_id: Option<String>,
    ) -> Result<LiveStatus, OperationError> {
        Err(OperationError::unavailable(
            "the native TikTok client is disabled in this build",
        ))
    }

    pub async fn live_disconnect(self: &Arc<Self>) -> LiveStatus {
        let _operation = self.live_monitor.operation.lock().await;
        self.stop_live_monitor().await;
        self.live.disconnect().await;
        self.live_status()
    }

    /// Picks the top live room for a session cookie and connects to it.
    /// Room choice is deterministic (first of the viewer-ordered rooms).
    #[cfg(feature = "provider-runtime")]
    pub async fn live_pick(
        self: &Arc<Self>,
        session_cookie: String,
    ) -> Result<LiveStatus, OperationError> {
        check_session_cookie_len(&session_cookie)?;
        let _operation = self.live_monitor.operation.lock().await;
        self.stop_live_monitor().await;
        drop(_operation);
        self.start_live_event_pump();
        let (generation, info) = self
            .live
            .pick_generation(session_cookie)
            .await
            .map_err(live_failure)?;
        if self.live.connection_snapshot().generation != generation || !self.live.is_connected() {
            return Ok(self.live_status());
        }
        Ok(LiveStatus {
            connected: true,
            unique_id: Some(info.unique_id),
            room_id: Some(info.room_id),
            connection_id: Some(format!("connection-{generation}")),
            native: true,
        })
    }

    #[cfg(not(feature = "provider-runtime"))]
    pub async fn live_pick(
        self: &Arc<Self>,
        _session_cookie: String,
    ) -> Result<LiveStatus, OperationError> {
        Err(OperationError::unavailable(
            "the native TikTok client is disabled in this build",
        ))
    }

    /// Browse currently-live rooms without connecting. Read-only: it never
    /// starts a session, awards points, or fires automation. A missing cookie
    /// falls through to TikTok's guest session.
    #[cfg(feature = "provider-runtime")]
    pub async fn live_channels(
        self: &Arc<Self>,
        keyword: Option<String>,
        offset: Option<u32>,
        limit: Option<u32>,
        session_cookie: String,
    ) -> Result<LiveChannelsResult, OperationError> {
        check_session_cookie_len(&session_cookie)?;
        let keyword = normalize_live_keyword(keyword);
        let offset = offset.unwrap_or(0);
        if offset > LIVE_CHANNELS_OFFSET_MAX {
            return Err(OperationError::invalid(format!(
                "offset must be at most {LIVE_CHANNELS_OFFSET_MAX}"
            )));
        }
        let limit = limit.unwrap_or(TIKTOK_SEARCH_PAGE_SIZE);
        if limit == 0 || limit > LIVE_CHANNELS_LIMIT_MAX {
            return Err(OperationError::invalid(format!(
                "limit must be between 1 and {LIVE_CHANNELS_LIMIT_MAX}"
            )));
        }
        let page = self
            .live
            .live_channels_page(
                &session_cookie,
                &keyword,
                LiveChannelsResult::page_start(offset) as usize,
            )
            .await
            .map_err(discovery_failure)?;
        Ok(LiveChannelsResult::from_page(page, offset, limit))
    }

    #[cfg(not(feature = "provider-runtime"))]
    pub async fn live_channels(
        self: &Arc<Self>,
        _keyword: Option<String>,
        _offset: Option<u32>,
        _limit: Option<u32>,
        _session_cookie: String,
    ) -> Result<LiveChannelsResult, OperationError> {
        Err(OperationError::unavailable(
            "the native TikTok client is disabled in this build",
        ))
    }
}

#[cfg(test)]
mod tests {
    use super::normalize_live_keyword;

    #[cfg(feature = "provider-runtime")]
    #[test]
    fn live_channels_slice_a_ranked_page_before_advancing_the_provider_offset() {
        use super::{LiveChannelsResult, LIVE_CHANNELS_OFFSET_MAX};
        use tiktools_provider_host::discovery::LiveRoom;

        let page = |offset: u32, count: u32, limit: u32| {
            let start = LiveChannelsResult::page_start(offset);
            let rooms = (start..start + count)
                .map(|id| LiveRoom {
                    unique_id: format!("creator{id}"),
                    room_id: id.to_string(),
                    nickname: String::new(),
                    title: String::new(),
                    viewers: 0,
                })
                .collect();
            LiveChannelsResult::from_page(rooms, offset, limit)
        };
        let first = page(10, 20, 3);
        assert_eq!(first.rooms.len(), 3);
        assert_eq!(first.rooms[2].room_id, "12");
        assert_eq!(first.next_offset, Some(13));
        let second = page(first.next_offset.unwrap(), 15, 3);
        assert_eq!(second.rooms[0].room_id, "13");
        assert_eq!(second.rooms.len(), 2);
        assert_eq!(second.next_offset, Some(20));
        assert_eq!(page(20, 0, 3).next_offset, None);
        assert_eq!(page(21, 20, 1).rooms[0].room_id, "21");
        let max = LIVE_CHANNELS_OFFSET_MAX;
        assert_eq!(page(max - 1, 20, 1).next_offset, Some(max));
        assert_eq!(page(max, 1, 1).next_offset, None);
    }

    #[cfg(feature = "provider-runtime")]
    #[test]
    fn host_discovery_unavailability_preserves_the_public_error_code() {
        use tiktools_provider_host::discovery::{DiscoveryFailure, DiscoveryFailureKind};
        let error = super::discovery_failure(DiscoveryFailure {
            kind: DiscoveryFailureKind::HostUnavailable,
            message: "provider profile is unavailable".to_owned(),
        });
        assert_eq!(error.code(), "unavailable");
    }

    #[test]
    fn keyword_defaults_to_live_when_absent_or_blank() {
        assert_eq!(normalize_live_keyword(None), "live");
        assert_eq!(normalize_live_keyword(Some("   ".to_owned())), "live");
    }

    #[test]
    fn keyword_is_trimmed_but_preserved() {
        assert_eq!(
            normalize_live_keyword(Some("  music  ".to_owned())),
            "music"
        );
    }

    #[test]
    fn keyword_is_capped_without_splitting_a_character() {
        let long = "é".repeat(200);
        let capped = normalize_live_keyword(Some(long));
        assert_eq!(capped.chars().count(), 64);
    }
}

#[cfg(all(test, feature = "provider-runtime"))]
mod live_failure_tests {
    use super::live_failure;
    use tiktools_provider_host::ProviderError;

    #[test]
    fn live_failures_keep_actionable_control_codes() {
        let cases = [
            (ProviderError::EmptySession, "unauthenticated"),
            (ProviderError::SessionExpired, "unauthenticated"),
            (ProviderError::ChallengeRequired, "challenge_required"),
            (ProviderError::CreatorOffline, "creator_offline"),
            (ProviderError::CreatorNotFound, "not_found"),
            (
                ProviderError::RateLimited { retry_after: None },
                "rate_limited",
            ),
        ];
        for (error, code) in cases {
            assert_eq!(live_failure(error).code, code);
        }
    }
}
