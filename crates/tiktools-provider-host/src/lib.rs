//! Local LIVE provider process supervision.
pub use tiktools_provider_api::*;
mod bus;
mod loss_tracking;
pub use bus::{ConnectionSnapshot, ConnectionState, StampedClientEvent};
pub use loss_tracking::{LostGeneration, TrackedReceiveError, TrackedReceiver};

use bus::{ConnectionOwner, EventSender};
use discovery::{DiscoveryFailure, DiscoveryFailureKind, LiveRoom};
use frame::{Frame, Request};
use std::{
    path::PathBuf,
    process::Stdio,
    time::{Duration, Instant},
};
use tiktools_provider_registry::{ProviderRegistry, RegistryError, ResolvedProvider};
use tokio::{
    process::{Child, ChildStdin, ChildStdout, Command},
    sync::broadcast,
};

const LAUNCH_ADMISSION_TIMEOUT: Duration = Duration::from_secs(5);

/// Launch settings owned by the application, never loaded from an untrusted manifest.
/// Avoid Debug because an operator-supplied URL may contain private information.
#[derive(Clone, Default)]
pub struct ProviderConfig {
    pub state_root: PathBuf,
    pub bundled_root: Option<PathBuf>,
    pub provider_id: String,
    pub environment: std::collections::BTreeMap<&'static str, std::ffi::OsString>,
}

impl ProviderConfig {
    pub fn registry(&self) -> Result<ProviderRegistry, ProviderError> {
        if !self.state_root.is_absolute() {
            return Err(ProviderError::Task(
                "provider profile is unavailable".into(),
            ));
        }
        Ok(ProviderRegistry::new(
            &self.state_root,
            self.bundled_root.clone(),
        ))
    }
    pub async fn resolve(&self) -> Result<ResolvedProvider, ProviderError> {
        let registry = self.registry()?;
        let id = self.provider_id.clone();
        let found = tokio::task::spawn_blocking(move || registry.resolve(&id))
            .await
            .map_err(|_| ProviderError::Task("provider resolution failed".into()))?
            .map_err(|e| ProviderError::Task(e.to_string()))?;
        Ok(found)
    }
}

fn launch_error(error: RegistryError) -> ProviderError {
    match error {
        RegistryError::LaunchTimedOut => ProviderError::RetryableTransport(error.to_string()),
        _ => ProviderError::Task(error.to_string()),
    }
}

fn ipc_error(_: std::io::Error) -> ProviderError {
    ProviderError::Transport("provider channel closed or invalid".into())
}

pub struct ProviderProcess {
    child: Child,
    input: Option<ChildStdin>,
    output: ChildStdout,
    drain_deadline: Option<tokio::time::Instant>,
}
const SESSION_DRAIN_TIMEOUT: Duration = Duration::from_secs(2);

fn begin_drain(input: &mut Option<ChildStdin>, deadline: &mut Option<tokio::time::Instant>) {
    drop(input.take());
    deadline.get_or_insert_with(|| tokio::time::Instant::now() + SESSION_DRAIN_TIMEOUT);
}

impl ProviderProcess {
    pub async fn start(config: &ProviderConfig, request: Request) -> Result<Self, ProviderError> {
        Self::launch(config, request, None).await
    }

    /// Start the exact provider selected by the caller after validating its manifest.
    pub async fn start_resolved(
        config: &ProviderConfig,
        request: Request,
        provider: ResolvedProvider,
    ) -> Result<Self, ProviderError> {
        Self::launch(config, request, Some(provider)).await
    }

    async fn launch(
        config: &ProviderConfig,
        request: Request,
        selected: Option<ResolvedProvider>,
    ) -> Result<Self, ProviderError> {
        // Pin the selection until spawn. A caller that already inspected a
        // manifest must never end up talking to a different provider.
        let registry = config.registry()?;
        let settings = config.clone();
        let cancelled = tokio_util::sync::CancellationToken::new();
        let _guard = cancelled.clone().drop_guard();
        let deadline = Instant::now() + LAUNCH_ADMISSION_TIMEOUT;
        let (mut child, request) = tokio::task::spawn_blocking(move || {
            registry.with_resolved_until(
                &settings.provider_id,
                deadline,
                || cancelled.is_cancelled(),
                |provider| {
                    if cancelled.is_cancelled()
                        || selected.is_some_and(|previous| {
                            previous.source != provider.source
                                || previous.manifest != provider.manifest
                                || previous.executable != provider.executable
                        })
                    {
                        return Err(ProviderError::Task("provider selection superseded".into()));
                    }
                    let child = Self::spawn(&settings, &request, provider)?;
                    Ok((child, request))
                },
            )
        })
        .await
        .map_err(|_| ProviderError::Task("provider launch failed".into()))?
        .map_err(launch_error)??;
        let mut output = child.stdout.take().expect("piped stdout");
        let mut input = child.stdin.take().expect("piped stdin");
        tokio::time::timeout(Duration::from_secs(5), async {
            match frame::read::<Frame>(&mut output).await.map_err(ipc_error)? {
                Frame::Hello {
                    id,
                    protocol: frame::PROTOCOL,
                } if id == config.provider_id => (),
                _ => {
                    return Err(ProviderError::Task(
                        "LIVE provider protocol mismatch".into(),
                    ))
                }
            }
            frame::write(&mut input, &request).await.map_err(ipc_error)
        })
        .await
        .map_err(|_| ProviderError::RetryableTransport("provider handshake timed out".into()))??;
        Ok(Self {
            child,
            input: Some(input),
            drain_deadline: None,
            output,
        })
    }

    fn spawn(
        config: &ProviderConfig,
        request: &Request,
        provider: ResolvedProvider,
    ) -> Result<Child, ProviderError> {
        let capability = match request {
            Request::Subscribe { .. } | Request::SubscribeV2 { .. } => "live.ingest",
            Request::Connect { .. } | Request::Pick { .. } => "live.connect",
            Request::Lookup { .. } | Request::Browse { .. } => "live.discovery",
        };
        let auth = match request {
            Request::Connect { request } => Some(request.session_cookie.as_str()),
            Request::Pick { session_cookie } | Request::Browse { session_cookie, .. } => {
                Some(session_cookie.as_str())
            }
            Request::Lookup { .. } | Request::Subscribe { .. } | Request::SubscribeV2 { .. } => {
                None
            }
        };
        if provider.manifest.id != config.provider_id
            || auth.is_some_and(|cookie| {
                let method = if cookie.is_empty() {
                    "guest"
                } else {
                    "session"
                };
                !provider.manifest.authentication.iter().any(|a| a == method)
            })
            || !provider
                .manifest
                .capabilities
                .iter()
                .any(|c| c == capability)
        {
            return Err(ProviderError::Task(
                "provider manifest does not authorize request".into(),
            ));
        }
        let mut command = Command::new(provider.executable);
        // A provider is a trusted native executable, not a sandbox. Do not
        // propagate unrelated service tokens, plugin config or loader overrides.
        command.env_clear();
        command.env(
            "TIKTOOLS_PROVIDER_DATA",
            config.state_root.join("runtime").join(&config.provider_id),
        );
        for key in [
            "PATH",
            "SystemRoot",
            "WINDIR",
            "TEMP",
            "TMP",
            "TMPDIR",
            "LANG",
            "SSL_CERT_FILE",
            "SSL_CERT_DIR",
            "TZ",
            "HOME",
            "USERPROFILE",
            "LOCALAPPDATA",
        ] {
            if let Some(value) = std::env::var_os(key) {
                command.env(key, value);
            }
        }
        command
            .kill_on_drop(true)
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::null());
        command.envs(&config.environment);
        #[cfg(windows)]
        command.creation_flags(0x08000000);
        command
            .spawn()
            .map_err(|_| ProviderError::Task("could not launch LIVE provider".into()))
    }
    async fn receive_frame(&mut self) -> Result<Frame, ProviderError> {
        frame::read(&mut self.output).await.map_err(ipc_error)
    }
    pub async fn receive(&mut self) -> Result<Frame, ProviderError> {
        Self::response(self.receive_frame().await?)
    }

    /// Request a cooperative end without abandoning any buffered output.
    pub fn begin_drain(&mut self) {
        begin_drain(&mut self.input, &mut self.drain_deadline);
    }

    /// Preserve the pending length-prefixed read across cancellation. The
    /// deadline covers the whole tail, even if the child keeps writing.
    pub async fn receive_until_stop(
        &mut self,
        stop: &tokio_util::sync::CancellationToken,
    ) -> Result<Frame, ProviderError> {
        let read = frame::read::<Frame>(&mut self.output);
        tokio::pin!(read);
        if self.drain_deadline.is_none() {
            tokio::select! {
                biased;
                () = stop.cancelled() => begin_drain(&mut self.input, &mut self.drain_deadline),
                frame = &mut read => return Self::response(frame.map_err(ipc_error)?),
            }
        }
        let end = self.drain_deadline.expect("drain started");
        let timeout = || ProviderError::Transport("provider session drain timed out".into());
        if tokio::time::Instant::now() >= end {
            return Err(timeout());
        }
        let frame = tokio::time::timeout_at(end, read)
            .await
            .map_err(|_| timeout())?
            .map_err(ipc_error)?;
        Self::response(frame)
    }

    fn response(frame: Frame) -> Result<Frame, ProviderError> {
        match frame {
            Frame::Failure { error } => Err(error),
            frame => Ok(frame),
        }
    }
    pub async fn stop(&mut self) {
        // Closing the request pipe lets a cooperative stream finish its
        // network teardown. A broken provider cannot hold up replacement.
        drop(self.input.take());
        if !matches!(
            tokio::time::timeout(Duration::from_millis(750), self.child.wait()).await,
            Ok(Ok(_))
        ) {
            let _ = self.child.kill().await;
        }
    }
}

pub struct ProviderClient {
    config: ProviderConfig,
    events: EventSender,
    owner: ConnectionOwner,
}
impl ProviderClient {
    pub fn new(config: ProviderConfig) -> Self {
        Self {
            config,
            events: EventSender::new(),
            owner: ConnectionOwner::new(),
        }
    }
    pub fn subscribe(&self) -> broadcast::Receiver<ClientEvent> {
        self.events.subscribe()
    }
    pub fn subscribe_stamped_with_loss(&self) -> TrackedReceiver {
        self.events.subscribe_stamped_with_loss()
    }
    pub fn connection_snapshot(&self) -> ConnectionSnapshot {
        self.owner.snapshot()
    }
    /// Permanently stop accepting new streams and finish the producer without fencing
    /// the observations already admitted for the last generation.
    pub async fn finish_stream(&self) -> Result<(), ProviderError> {
        self.owner.finish_stream().await
    }

    pub async fn disconnect(&self) -> Result<(), ProviderError> {
        let generation = self.owner.disconnect().await?;
        self.events.send(
            generation,
            ClientEvent::Disconnected {
                reason: "disconnect requested".into(),
            },
        );
        Ok(())
    }
    pub async fn connect_generation(
        &self,
        request: ConnectRequest,
    ) -> Result<(u64, ConnectionInfo), ProviderError> {
        self.open(Request::Connect { request }).await
    }
    pub async fn pick_generation(
        &self,
        session_cookie: String,
    ) -> Result<(u64, ConnectionInfo), ProviderError> {
        self.open(Request::Pick { session_cookie }).await
    }
    async fn open(&self, request: Request) -> Result<(u64, ConnectionInfo), ProviderError> {
        let events = self.events.clone();
        let config = self.config.clone();
        self.owner
            .connect(move |generation, stop, state, ready| async move {
                let result = bus::interruptible_startup(&stop, async {
                    let mut process = ProviderProcess::start(&config, request).await?;
                    let frame = process.receive().await?;
                    Ok((process, connected(frame)?))
                })
                .await;
                let (mut process, info) = match result {
                    Ok(value) => value,
                    Err(error) => {
                        if !stop.is_cancelled() {
                            state.transition(generation, ConnectionState::Failed);
                            events.send(
                                generation,
                                ClientEvent::Error {
                                    phase: ErrorPhase::Connect,
                                    message: error.to_string(),
                                },
                            );
                        }
                        let _ = ready.send(Err(error));
                        return;
                    }
                };
                let mut ready = Some(ready);
                if !state.commit_ready(generation, || {
                    events.send(generation, ClientEvent::Connected(info.clone()));
                    let _ = ready.take().expect("startup response").send(Ok(info));
                }) {
                    process.stop().await;
                    let _ = ready
                        .expect("startup cancelled")
                        .send(Err(ProviderError::Task("connection superseded".into())));
                    return;
                }
                relay_live_stream(
                    &mut process.output,
                    || drop(process.input.take()),
                    &stop,
                    &state,
                    &events,
                    generation,
                    STREAM_DRAIN_DEADLINE,
                )
                .await;
                process.stop().await;
            })
            .await
    }
    async fn query(&self, request: Request) -> Result<Frame, ProviderError> {
        bus::interruptible(&tokio_util::sync::CancellationToken::new(), async {
            let mut process = ProviderProcess::start(&self.config, request).await?;
            // Preserve the origin of a failure. A child may send its own Task
            // response, whereas local launch errors never produce a frame.
            process.receive_frame().await
        })
        .await
    }
    pub async fn creator_live_room(&self, creator: &str) -> Result<Option<String>, ProviderError> {
        match self
            .query(Request::Lookup {
                creator: creator.into(),
            })
            .await?
        {
            Frame::Room { room_id } => Ok(room_id),
            Frame::Failure { error } => Err(error),
            _ => Err(ProviderError::Discovery("invalid room response".into())),
        }
    }
    pub async fn live_channels_page(
        &self,
        session_cookie: &str,
        keyword: &str,
        offset: usize,
    ) -> Result<Vec<LiveRoom>, DiscoveryFailure> {
        browse_response(
            self.query(Request::Browse {
                session_cookie: session_cookie.into(),
                keyword: keyword.into(),
                offset,
            })
            .await,
        )
    }
}

// The native close may take three seconds. Leave room for process reaping
// (750 ms) within ConnectionOwner's five-second retirement deadline.
const STREAM_DRAIN_DEADLINE: Duration = Duration::from_millis(3500);

async fn relay_live_stream(
    output: &mut (impl tokio::io::AsyncRead + Unpin),
    close_request: impl FnOnce(),
    stop: &tokio_util::sync::CancellationToken,
    state: &bus::LifecycleState,
    events: &EventSender,
    generation: u64,
    drain_deadline: Duration,
) {
    // Keep the same reader future across cancellation. A length prefix or
    // part of a payload may already have been consumed when stop wins.
    let forward = async {
        loop {
            // A continuously writable child must not starve the drain timer.
            if stop.is_cancelled() {
                tokio::task::yield_now().await;
            }
            let next = frame::read(output).await.map_err(ipc_error);
            let Some(event) = relay_live_frame(events, generation, next) else {
                continue;
            };
            let ended = matches!(event, ClientEvent::Disconnected { .. });
            if stop.is_cancelled() {
                // Only the owner may publish the new lifecycle after retirement.
                // The terminal frame confirms all prior observations were relayed.
                if ended {
                    return;
                }
                if matches!(event, ClientEvent::Event(_)) {
                    events.send(generation, event);
                }
                continue;
            }
            match &event {
                ClientEvent::Connected(_) => {
                    state.transition(generation, ConnectionState::Connected)
                }
                ClientEvent::Reconnecting { .. } => {
                    state.transition(generation, ConnectionState::Reconnecting)
                }
                ClientEvent::Disconnected { .. } => {
                    state.transition(generation, ConnectionState::Failed)
                }
                _ => (),
            }
            events.send(generation, event);
            if ended {
                return;
            }
        }
    };
    tokio::pin!(forward);
    tokio::select! {
        biased;
        () = stop.cancelled() => {
            close_request();
            if tokio::time::timeout(drain_deadline, forward).await.is_err() {
                events.send_gap(generation, None);
            }
        }
        () = &mut forward => {}
    }
}

fn relay_live_frame(
    events: &EventSender,
    generation: u64,
    next: Result<Frame, ProviderError>,
) -> Option<ClientEvent> {
    let reason = match next {
        Ok(frame @ Frame::Connected { .. }) => match connected(frame) {
            Ok(info) => return Some(ClientEvent::Connected(info)),
            Err(error) => error.to_string(),
        },
        Ok(Frame::Gap { lost }) if lost > 0 => {
            events.send_gap(generation, Some(lost));
            return None;
        }
        Ok(Frame::Event { event }) if !matches!(*event, ClientEvent::Connected(_)) => {
            return Some(*event);
        }
        _ => "provider stopped or returned an invalid event".into(),
    };
    // A broken stream leaves the provider's queued events unaccounted for.
    // An explicit Disconnected event above confirms the end of the stream.
    events.send_gap(generation, None);
    Some(ClientEvent::Disconnected { reason })
}

fn browse_response(
    response: Result<Frame, ProviderError>,
) -> Result<Vec<LiveRoom>, DiscoveryFailure> {
    match response {
        Ok(Frame::Rooms { result }) => result,
        Ok(Frame::Failure { error }) => Err(DiscoveryFailure {
            kind: match error {
                ProviderError::EmptySession
                | ProviderError::SessionExpired
                | ProviderError::ChallengeRequired => DiscoveryFailureKind::AuthRequired,
                ProviderError::RateLimited { .. } => DiscoveryFailureKind::RateLimited,
                ProviderError::RetryableTransport(_) | ProviderError::Transport(_) => {
                    DiscoveryFailureKind::Transport
                }
                _ => DiscoveryFailureKind::Refused,
            },
            message: error.to_string(),
        }),
        Err(error) => Err(DiscoveryFailure {
            kind: match error {
                ProviderError::Task(_) => DiscoveryFailureKind::HostUnavailable,
                _ => DiscoveryFailureKind::Transport,
            },
            message: error.to_string(),
        }),
        _ => Err(DiscoveryFailure {
            kind: DiscoveryFailureKind::InvalidResponse,
            message: "invalid browse response".into(),
        }),
    }
}

fn connected(frame: Frame) -> Result<ConnectionInfo, ProviderError> {
    let Frame::Connected {
        mut info,
        verified_creator,
        streakable,
    } = frame
    else {
        return Err(ProviderError::Task("expected a connection response".into()));
    };
    if info.room_id.is_empty()
        || info.unique_id.is_empty()
        || info.unique_id.len() > 256
        || info.gifts.len() > 4096
    {
        return Err(ProviderError::Task(
            "invalid connection identity or catalog".into(),
        ));
    }
    info.verified_creator = verified_creator.filter(|v| v == &info.unique_id);
    let streakable = streakable
        .into_iter()
        .collect::<std::collections::HashSet<_>>();
    for gift in &mut info.gifts {
        gift.streakable = streakable.contains(&gift.id);
    }
    Ok(info)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn retirement_finishes_partial_frames_and_preserves_tail_order_before_replacement() {
        use tokio::io::AsyncWriteExt;
        let events = EventSender::new();
        let mut tracked = events.subscribe_stamped_with_loss();
        let state = bus::LifecycleState::new();
        let stop = tokio_util::sync::CancellationToken::new();
        let (mut host, mut child) = tokio::io::duplex(32);
        let (closed, request_eof) = tokio::sync::oneshot::channel();
        let like = ClientEvent::Event(events::ProviderEvent {
            base: events::CanonicalLiveEvent::Like(events::LikeEvent::default()),
            metadata: events::EventMetadata {
                method: "like".into(),
                msg_id: 42,
                is_history: false,
            },
            gift: None,
        });
        let mut bytes = Vec::new();
        frame::write(
            &mut bytes,
            &Frame::Event {
                event: Box::new(like),
            },
        )
        .await
        .unwrap();
        child.write_all(&bytes[..9]).await.unwrap();
        let relay = relay_live_stream(
            &mut host,
            || closed.send(()).unwrap(),
            &stop,
            &state,
            &events,
            7,
            STREAM_DRAIN_DEADLINE,
        );
        tokio::pin!(relay);
        // Poll until the partially read frame blocks. Starting a fresh read
        // on cancellation would interpret the remaining JSON as a length.
        tokio::select! {
            biased;
            () = &mut relay => panic!("retired before cancellation"),
            () = std::future::ready(()) => (),
        }
        stop.cancel();
        let finish = async {
            request_eof.await.unwrap();
            child.write_all(&bytes[9..]).await.unwrap();
            frame::write(&mut child, &Frame::Gap { lost: 11 })
                .await
                .unwrap();
            frame::write(
                &mut child,
                &Frame::Event {
                    event: Box::new(ClientEvent::Disconnected {
                        reason: "retired".into(),
                    }),
                },
            )
            .await
            .unwrap();
        };
        tokio::time::timeout(Duration::from_secs(2), async {
            tokio::join!(relay, finish)
        })
        .await
        .unwrap();
        events.send(
            8,
            ClientEvent::Reconnecting {
                attempt: 1,
                delay_ms: 0,
            },
        );
        let last = tracked.recv().await.unwrap();
        assert_eq!(last.generation, 7);
        assert!(matches!(last.event, ClientEvent::Event(data) if data.msg_id() == 42));
        assert!(
            matches!(tracked.recv().await, Err(TrackedReceiveError::Lagged {
            count: Some(11), generations: Some(entries)
        }) if entries[0].generation == 7)
        );
        assert_eq!(tracked.recv().await.unwrap().generation, 8);
    }

    #[tokio::test]
    async fn retirement_reports_unconfirmed_tail_on_timeout_or_eof() {
        for eof in [false, true] {
            let events = EventSender::new();
            let mut tracked = events.subscribe_stamped_with_loss();
            let stop = tokio_util::sync::CancellationToken::new();
            stop.cancel();
            let (mut host, child) = tokio::io::duplex(16);
            let _keep_open = (!eof).then_some(child);
            let mut closed = false;
            let state = bus::LifecycleState::new();
            tokio::time::timeout(
                Duration::from_secs(2),
                relay_live_stream(
                    &mut host,
                    || closed = true,
                    &stop,
                    &state,
                    &events,
                    7,
                    Duration::from_millis(10),
                ),
            )
            .await
            .unwrap();
            assert!(closed);
            events.send(
                8,
                ClientEvent::Disconnected {
                    reason: "requested".into(),
                },
            );
            assert!(
                matches!(tracked.recv().await, Err(TrackedReceiveError::Lagged {
                count: None, generations: Some(entries)
            }) if entries.len() == 1 && entries[0].generation == 7)
            );
            assert_eq!(tracked.recv().await.unwrap().generation, 8);
        }
    }

    #[tokio::test]
    async fn broken_stream_reports_unknown_loss_before_disconnect() {
        let events = EventSender::new();
        let mut tracked = events.subscribe_stamped_with_loss();
        let mut legacy = events.subscribe();
        let (mut output, child) = tokio::io::duplex(64);
        drop(child);
        let next = frame::read::<Frame>(&mut output).await.map_err(ipc_error);
        let event = relay_live_frame(&events, 7, next).expect("terminal event");
        events.send(7, event);

        assert!(matches!(
            tracked.recv().await,
            Err(TrackedReceiveError::Lagged { count: None, generations: Some(entries) })
                if entries.len() == 1 && entries[0].generation == 7
        ));
        assert!(matches!(
            tracked.recv().await.unwrap().event,
            ClientEvent::Disconnected { .. }
        ));
        assert!(matches!(
            legacy.try_recv(),
            Ok(ClientEvent::Disconnected { .. })
        ));
        assert!(matches!(
            legacy.try_recv(),
            Err(broadcast::error::TryRecvError::Empty)
        ));
    }

    #[tokio::test]
    async fn explicit_provider_disconnect_has_no_unconfirmed_loss() {
        let events = EventSender::new();
        let mut tracked = events.subscribe_stamped_with_loss();
        let next = Ok(Frame::Event {
            event: Box::new(ClientEvent::Disconnected {
                reason: "ended".into(),
            }),
        });
        let event = relay_live_frame(&events, 7, next).expect("terminal event");
        events.send(7, event);

        assert!(matches!(
            tracked.recv().await.unwrap().event,
            ClientEvent::Disconnected { reason } if reason == "ended"
        ));
    }

    #[tokio::test]
    async fn browse_reports_unavailable_profile_as_a_host_failure() {
        let client = ProviderClient::new(ProviderConfig::default());
        let error = client.live_channels_page("", "", 0).await.unwrap_err();
        assert_eq!(error.kind, DiscoveryFailureKind::HostUnavailable);
    }

    #[test]
    fn browse_keeps_provider_refusals_and_admission_deadlines_distinct() {
        let refusal = browse_response(Ok(Frame::Failure {
            error: ProviderError::Task("browse disabled".into()),
        }))
        .unwrap_err();
        assert_eq!(refusal.kind, DiscoveryFailureKind::Refused);

        let timeout =
            browse_response(Err(launch_error(RegistryError::LaunchTimedOut))).unwrap_err();
        assert_eq!(timeout.kind, DiscoveryFailureKind::Transport);
    }
}
