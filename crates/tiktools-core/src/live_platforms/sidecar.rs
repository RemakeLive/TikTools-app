//! Host-owned process sessions for independently installed providers.
use super::validate::valid_stream;
use crate::{control::OperationError, recover_mutex, AppCore};
use std::sync::{Arc, Weak};
use tiktools_live::{LiveIngestBatch, PlatformIngestMessage};
use tiktools_provider_host::{
    frame::{Frame, Request},
    ProviderConfig, ProviderProcess,
};
use tokio_util::sync::CancellationToken;

pub(crate) const TIKTOK_PROVIDER_ID: &str = "org.remakelive.tiktok";

fn config(core: &AppCore, id: &str) -> ProviderConfig {
    let paths = core.db.paths();
    let bundled_root = crate::paths::bundled_provider_root();
    ProviderConfig {
        state_root: paths.data.join("providers"),
        bundled_root,
        provider_id: id.to_owned(),
        ..Default::default()
    }
}
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Phase {
    Waiting,
    Active,
    Ended,
}

fn next_phase(
    message: &PlatformIngestMessage,
    phase: Phase,
    expected_stream: &str,
    expected_channel: &str,
    caps: &[String],
) -> Result<Phase, &'static str> {
    match (phase, message) {
        (
            Phase::Waiting,
            PlatformIngestMessage::SessionStart {
                stream,
                channel,
                capabilities,
            },
        ) if stream == expected_stream
            && channel.id == expected_channel
            && capabilities.within_manifest(caps) =>
        {
            Ok(Phase::Active)
        }
        // The host projects the lifecycle events from SessionStart/End.
        // Accepting a second copy as a viewer event would double-fire rules.
        (Phase::Active, PlatformIngestMessage::Event { event, .. })
            if matches!(
                event.payload,
                tiktools_live::LivePayload::Connected | tiktools_live::LivePayload::Disconnected
            ) =>
        {
            Err("provider cannot emit host lifecycle events")
        }
        (
            Phase::Active,
            PlatformIngestMessage::SessionState {
                state: tiktools_live::SessionState::Disconnected,
                ..
            },
        ) => Err("provider must use SessionEnd to disconnect"),
        (
            Phase::Active,
            PlatformIngestMessage::SessionState { stream, .. }
            | PlatformIngestMessage::Gap { stream, .. }
            | PlatformIngestMessage::Event { stream, .. },
        ) if stream == expected_stream => Ok(Phase::Active),
        (Phase::Active, PlatformIngestMessage::SessionEnd { stream, .. })
            if stream == expected_stream =>
        {
            Ok(Phase::Ended)
        }
        _ => Err("provider sent an invalid session transition"),
    }
}

fn cancellation_error(token: &CancellationToken) -> Option<OperationError> {
    token
        .is_cancelled()
        .then(|| OperationError::unavailable("provider connection cancelled"))
}

/// If the caller drops the connect future, the supervisor still owns and cleans
/// up the child. Cancel it unless startup was delivered successfully.
struct CancelOnDrop(Option<CancellationToken>);
impl Drop for CancelOnDrop {
    fn drop(&mut self) {
        if let Some(token) = self.0.take() {
            token.cancel();
        }
    }
}

impl AppCore {
    pub fn list_live_providers(&self) -> Result<serde_json::Value, String> {
        let registry = config(self, TIKTOK_PROVIDER_ID)
            .registry()
            .map_err(|e| e.to_string())?;
        serde_json::to_value(registry.list().map_err(|e| e.to_string())?).map_err(|e| e.to_string())
    }
    pub fn list_live_provider_sessions(&self) -> Result<serde_json::Value, String> {
        let sessions = recover_mutex(&self.live_platforms.sessions, "live platform sessions");
        let snapshots: Vec<_> = sessions
            .values()
            .filter(|session| !session.ended && session.platform.starts_with("provider:"))
            .cloned()
            .collect();
        serde_json::to_value(snapshots).map_err(|e| e.to_string())
    }
    /// Guest discovery never forwards the native provider's session or starts a stream.
    pub async fn browse_live_provider(
        &self,
        id: String,
        keyword: String,
    ) -> Result<crate::control::LiveChannelsResult, OperationError> {
        use crate::control::{LiveChannel, LiveChannelsResult};
        if id == TIKTOK_PROVIDER_ID
            || id.is_empty()
            || id.len() > 128
            || keyword.chars().count() > 64
            || keyword.chars().any(char::is_control)
        {
            return Err(OperationError::invalid("invalid provider or search term"));
        }
        static BROWSES: tokio::sync::Semaphore = tokio::sync::Semaphore::const_new(2);
        let _permit = BROWSES
            .try_acquire()
            .map_err(|_| OperationError::unavailable("directory busy"))?;
        if self
            .shutdown_started
            .load(std::sync::atomic::Ordering::Acquire)
        {
            return Err(OperationError::unavailable("host is shutting down"));
        }
        let client = tiktools_provider_host::ProviderClient::new(config(self, &id));
        let page = tokio::time::timeout(
            std::time::Duration::from_secs(10),
            client.live_channels_page("", keyword.trim(), 0),
        )
        .await
        .map_err(|_| OperationError::unavailable("directory timed out"))?
        .map_err(|_| OperationError::unavailable("provider directory unavailable"))?;
        let mut seen = std::collections::HashSet::new();
        let rooms = page
            .into_iter()
            .filter(|room| {
                !room.unique_id.is_empty()
                    && room.unique_id.len() <= 256
                    && room.unique_id.trim() == room.unique_id
                    && !room.unique_id.chars().any(char::is_control)
                    && room.room_id.len() <= 256
                    && room.nickname.len() <= 512
                    && room.title.len() <= 1024
                    && room.viewers <= 9_007_199_254_740_991
                    && seen.insert(room.unique_id.to_lowercase())
            })
            .take(50)
            .map(|room| LiveChannel {
                unique_id: room.unique_id,
                room_id: room.room_id,
                nickname: room.nickname,
                title: room.title,
                viewers: room.viewers,
            })
            .collect();
        Ok(LiveChannelsResult {
            rooms,
            next_offset: None,
            fetched_at: crate::helpers::now_millis(),
            source: id,
        })
    }

    pub async fn connect_live_provider(
        self: &Arc<Self>,
        id: String,
        stream: String,
        channel: String,
    ) -> Result<(), OperationError> {
        if id == TIKTOK_PROVIDER_ID {
            return Err(OperationError::invalid(
                "use the TikTok connection commands for the bundled provider",
            ));
        }
        if !valid_stream(&stream)
            || channel.is_empty()
            || channel.len() > 256
            || channel.trim() != channel
            || channel.chars().any(char::is_control)
        {
            return Err(OperationError::invalid("invalid stream or channel"));
        }
        if self
            .shutdown_started
            .load(std::sync::atomic::Ordering::Acquire)
        {
            return Err(OperationError::unavailable("host is shutting down"));
        }
        let config = config(self, &id);
        let resolved = config
            .resolve()
            .await
            .map_err(|e| OperationError::unavailable(e.to_string()))?;
        let caps = resolved.manifest.capabilities.clone();
        let key = (id.clone(), stream.clone());
        let token = CancellationToken::new();
        let generation = self.next_sequence();
        {
            let mut sessions = recover_mutex(&self.live_platforms.sidecars, "provider processes");
            if self
                .shutdown_started
                .load(std::sync::atomic::Ordering::Acquire)
            {
                return Err(OperationError::unavailable("host is shutting down"));
            }
            if sessions.len() >= 128
                || sessions
                    .keys()
                    .filter(|(provider, _)| provider == &id)
                    .count()
                    >= 32
            {
                return Err(OperationError::unavailable(
                    "provider session capacity reached",
                ));
            }
            if sessions.contains_key(&key) {
                return Err(OperationError::conflict(
                    "provider stream already connected",
                ));
            }
            sessions.insert(key.clone(), (generation, token.clone()));
        }
        let (request, schema_ceiling) = if tiktools_live::extended_manifest(&caps) {
            (
                Request::SubscribeV2 {
                    stream: stream.clone(),
                    channel: channel.clone(),
                },
                tiktools_live::EXTENDED_SCHEMA_VERSION,
            )
        } else {
            (
                Request::Subscribe {
                    stream: stream.clone(),
                    channel: channel.clone(),
                },
                tiktools_live::SCHEMA_VERSION,
            )
        };
        let owner = Arc::downgrade(self);
        let (ready_tx, ready_rx) = tokio::sync::oneshot::channel::<Result<(), OperationError>>();
        let mut caller_guard = CancelOnDrop(Some(token.clone()));
        tokio::spawn(async move {
            let identity = format!("provider:{id}");
            let mut phase = Phase::Waiting;
            let mut ready = Some(ready_tx);
            let mut failure =
                OperationError::unavailable("provider exited before starting the session");
            let start = tokio::select! {
                biased;
                _ = token.cancelled() => Err(OperationError::unavailable("provider connection cancelled")),
                result = ProviderProcess::start_resolved(&config, request, resolved) => result.map_err(|e| OperationError::unavailable(e.to_string())),
            };
            if let Ok(mut process) = start {
                'receive: loop {
                    // A pending read remains owned by receive_until_stop when
                    // cancellation closes the request pipe and starts draining.
                    let next = if phase == Phase::Active {
                        process.receive_until_stop(&token).await
                    } else {
                        tokio::select! {
                            biased;
                            _ = token.cancelled() => {
                                failure = OperationError::unavailable("provider connection cancelled");
                                break;
                            }
                            next = process.receive() => next
                        }
                    };
                    let batch = match next {
                        Ok(Frame::Ingest { batch }) => batch,
                        Ok(_) => {
                            failure = OperationError::unavailable("unexpected provider frame");
                            break;
                        }
                        Err(error) => {
                            failure = OperationError::unavailable(error.to_string());
                            break;
                        }
                    };
                    if !batch.schema_is_supported(schema_ceiling)
                        || batch.messages.is_empty()
                        || batch.messages.len() > tiktools_live::MAX_BATCH_MESSAGES
                    {
                        failure = OperationError::unavailable("invalid provider batch");
                        break;
                    }
                    // Check the complete transition before publishing any part of a frame.
                    let mut checked = phase;
                    for message in &batch.messages {
                        match next_phase(message, checked, &stream, &channel, &caps) {
                            Ok(next) => checked = next,
                            Err(error) => {
                                failure = OperationError::unavailable(error);
                                break 'receive;
                            }
                        }
                    }
                    for message in batch.messages {
                        if token.is_cancelled() {
                            // Finish projecting a validated batch once its session
                            // has started, even if readiness is still pending.
                            if phase == Phase::Waiting {
                                failure =
                                    OperationError::unavailable("provider connection cancelled");
                                break 'receive;
                            }
                            process.begin_drain();
                        }
                        let next = next_phase(&message, phase, &stream, &channel, &caps)
                            .expect("prevalidated transition");
                        let Some(core) = Weak::upgrade(&owner) else {
                            break 'receive;
                        };
                        let result = core
                            .ingest_validated_platform_batch(
                                &identity,
                                LiveIngestBatch::new(vec![message]),
                            )
                            .await;
                        match result {
                            Ok(outcome) if outcome.rejected == 0 && outcome.accepted == 1 => {
                                phase = next
                            }
                            Ok(outcome)
                                if outcome.rejected == 0
                                    && outcome.duplicates == 1
                                    && phase == Phase::Active =>
                            {
                                // A retry was already projected.
                            }
                            Ok(_) => {
                                failure = OperationError::unavailable("provider event rejected");
                                break 'receive;
                            }
                            Err(error) => {
                                failure = OperationError::unavailable(error);
                                break 'receive;
                            }
                        }
                    }
                    // Serialize the readiness commit with disconnect, which
                    // accepts cancellation under the same registry lock.
                    if ready.is_some() {
                        let Some(core) = Weak::upgrade(&owner) else {
                            break;
                        };
                        let sessions =
                            recover_mutex(&core.live_platforms.sidecars, "provider processes");
                        if let Some(error) = cancellation_error(&token) {
                            failure = error;
                            break;
                        }
                        if let Some(tx) = ready.take() {
                            if tx.send(Ok(())).is_err() {
                                break;
                            }
                        }
                        drop(sessions);
                    }
                    if phase == Phase::Ended {
                        break;
                    }
                }
                process.stop().await;
            } else if let Err(error) = start {
                failure = error;
            }
            if let Some(core) = Weak::upgrade(&owner) {
                // A rejected start can still have created a session before its
                // downstream publication failed. Clean it up when present.
                let still_active =
                    recover_mutex(&core.live_platforms.sessions, "live platform sessions")
                        .get(&(identity.clone(), stream.clone()))
                        .is_some_and(|session| !session.ended);
                if still_active {
                    let batch = LiveIngestBatch::new(vec![PlatformIngestMessage::SessionEnd {
                        stream,
                        error: Some(tiktools_live::PlatformError {
                            code: "provider_loss_unconfirmed".into(),
                            message: "The provider stopped without confirming session end; event loss is unknown.".into(),
                        }),
                    }]);
                    let _ = core.ingest_validated_platform_batch(&identity, batch).await;
                }
                core.remove_provider_generation(&key, generation);
            }
            if let Some(tx) = ready {
                let _ = tx.send(Err(failure));
            }
        });
        let result = tokio::time::timeout(std::time::Duration::from_secs(10), ready_rx)
            .await
            .map_err(|_| OperationError::timeout("provider session startup timed out"))?
            .map_err(|_| OperationError::unavailable("provider supervisor exited"))?;
        if result.is_ok() {
            caller_guard.0 = None;
        }
        result
    }

    fn remove_provider_generation(&self, key: &(String, String), generation: u64) {
        let mut sessions = recover_mutex(&self.live_platforms.sidecars, "provider processes");
        if sessions
            .get(key)
            .is_some_and(|(current, _)| *current == generation)
        {
            sessions.remove(key);
            self.live_platforms.sidecars_changed.notify_waiters();
        }
    }
    pub fn disconnect_live_provider(&self, id: &str, stream: &str) -> Result<(), String> {
        self.disconnect_live_provider_checked(id, stream, None)
            .map_err(|error| error.message)
    }

    /// Conditionally cancel the current process while holding the process
    /// registry lock, so a delayed stop cannot retire its successor.
    pub fn disconnect_live_provider_checked(
        &self,
        id: &str,
        stream: &str,
        expected_session_id: Option<&str>,
    ) -> Result<(), OperationError> {
        let processes = recover_mutex(&self.live_platforms.sidecars, "provider processes");
        let (_, token) = processes
            .get(&(id.to_owned(), stream.to_owned()))
            .ok_or_else(|| OperationError::not_found("provider stream not found"))?;
        if let Some(expected) = expected_session_id {
            let sessions = recover_mutex(&self.live_platforms.sessions, "live platform sessions");
            let current = sessions.get(&(format!("provider:{id}"), stream.to_owned()));
            if !current.is_some_and(|session| !session.ended && session.session_id == expected) {
                return Err(OperationError::conflict("provider session has changed"));
            }
        }
        token.cancel();
        Ok(())
    }
    /// Cancel every connection attempt and wait for each child and its final
    /// disconnect event before the host starts draining downstream writers.
    pub(crate) async fn stop_all_live_providers(&self) -> bool {
        {
            let sessions = recover_mutex(&self.live_platforms.sidecars, "provider processes");
            for (_, token) in sessions.values() {
                token.cancel();
            }
        }
        tokio::time::timeout(std::time::Duration::from_secs(5), async {
            loop {
                let notified = self.live_platforms.sidecars_changed.notified();
                tokio::pin!(notified);
                notified.as_mut().enable();
                if recover_mutex(&self.live_platforms.sidecars, "provider processes").is_empty() {
                    break;
                }
                notified.await;
            }
        })
        .await
        .is_ok()
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    use tiktools_live::Capabilities;
    #[test]
    fn session_transitions_enforce_ownership_and_order() {
        let start = |stream: &str, channel: &str| PlatformIngestMessage::SessionStart {
            stream: stream.into(),
            channel: tiktools_live::ChannelInput {
                id: channel.into(),
                handle: channel.into(),
                room_id: String::new(),
            },
            capabilities: Capabilities {
                chat: true,
                ..Default::default()
            },
        };
        let end = || PlatformIngestMessage::SessionEnd {
            stream: "one".into(),
            error: None,
        };
        let allowed = vec!["live.chat".into()];
        let spoofed = PlatformIngestMessage::Event {
            stream: "one".into(),
            event: Box::new(tiktools_live::LiveEventInput {
                source_event_id: None,
                occurred_at: None,
                is_history: false,
                user: None,
                payload: tiktools_live::LivePayload::Disconnected,
                extensions: Default::default(),
            }),
        };
        assert!(next_phase(&spoofed, Phase::Active, "one", "alice", &allowed).is_err());
        assert_eq!(
            next_phase(
                &start("one", "alice"),
                Phase::Waiting,
                "one",
                "alice",
                &allowed
            ),
            Ok(Phase::Active)
        );
        assert!(next_phase(
            &start("two", "alice"),
            Phase::Waiting,
            "one",
            "alice",
            &allowed
        )
        .is_err());
        assert!(next_phase(
            &start("one", "bob"),
            Phase::Waiting,
            "one",
            "alice",
            &allowed
        )
        .is_err());
        assert!(next_phase(&start("one", "alice"), Phase::Waiting, "one", "alice", &[]).is_err());
        assert!(next_phase(&end(), Phase::Waiting, "one", "alice", &allowed).is_err());
        assert!(next_phase(
            &start("one", "alice"),
            Phase::Active,
            "one",
            "alice",
            &allowed
        )
        .is_err());
        assert_eq!(
            next_phase(&end(), Phase::Active, "one", "alice", &allowed),
            Ok(Phase::Ended)
        );
        assert!(next_phase(&end(), Phase::Ended, "one", "alice", &allowed).is_err());
    }
    #[test]
    fn dropped_startup_cancels_supervisor() {
        let token = CancellationToken::new();
        let guard = CancelOnDrop(Some(token.clone()));
        assert!(!token.is_cancelled());
        drop(guard);
        assert!(token.is_cancelled());
        let retained = CancellationToken::new();
        let mut accepted = CancelOnDrop(Some(retained.clone()));
        accepted.0 = None;
        drop(accepted);
        assert!(!retained.is_cancelled());
    }
    #[test]
    fn cancellation_fences_further_messages_and_readiness() {
        let token = CancellationToken::new();
        assert!(cancellation_error(&token).is_none());
        token.cancel();
        let error = cancellation_error(&token).unwrap();
        assert_eq!(error.code, "unavailable");
    }

    #[test]
    fn declared_capabilities_are_an_upper_bound() {
        let caps = Capabilities {
            chat: true,
            gifts: true,
            ..Default::default()
        };
        assert!(!caps.within_manifest(&["live.chat".into()]));
        assert!(caps.within_manifest(&["live.chat".into(), "live.gifts".into()]));

        let start = PlatformIngestMessage::SessionStart {
            stream: "one".into(),
            channel: tiktools_live::ChannelInput {
                id: "alice".into(),
                handle: "alice".into(),
                room_id: "room".into(),
            },
            capabilities: Capabilities {
                questions: true,
                ..Default::default()
            },
        };
        assert!(next_phase(
            &start,
            Phase::Waiting,
            "one",
            "alice",
            &["live.control".into()]
        )
        .is_err());
        assert_eq!(
            next_phase(
                &start,
                Phase::Waiting,
                "one",
                "alice",
                &["live.questions".into()]
            ),
            Ok(Phase::Active)
        );
    }
}
