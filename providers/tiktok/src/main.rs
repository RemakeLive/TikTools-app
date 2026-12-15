//! TikTok transport adapter. A single invocation owns at most one LIVE session.
#![forbid(unsafe_code)]

use std::io;
use tiktools_provider_sdk::{
    api::{
        self,
        events::{CanonicalLiveEvent, EventMetadata, GiftEnrichment, ProviderEvent},
        ProviderError,
    },
    Frame, Request, Session,
};
use tiktools_tiktok::{
    ClientEvent, ConnectionInfo, ConnectionState, NativeTikTokClient, TikTokError,
};
use tokio::sync::broadcast::error::RecvError;

const ID: &str = "org.remakelive.tiktok";

fn failure(error: TikTokError) -> Frame {
    use ProviderError as E;
    let error = match error {
        TikTokError::InvalidCreator => E::InvalidCreator,
        TikTokError::EmptySession => E::EmptySession,
        TikTokError::SessionExpired => E::SessionExpired,
        TikTokError::ChallengeRequired => E::ChallengeRequired,
        TikTokError::CreatorOffline => E::CreatorOffline,
        TikTokError::CreatorNotFound => E::CreatorNotFound,
        TikTokError::RateLimited { retry_after } => E::RateLimited { retry_after },
        TikTokError::RetryableTransport(_) => {
            E::RetryableTransport("temporary connection failure".into())
        }
        TikTokError::Discovery(_) => E::Discovery("room lookup failed".into()),
        TikTokError::Bundle(_) => E::Bundle("bundle unavailable".into()),
        TikTokError::Signer(_) => E::Signer("signing unavailable".into()),
        TikTokError::Transport(_) => E::Transport("connection failed".into()),
        TikTokError::Task(_) => E::Task("provider task failed".into()),
    };
    Frame::Failure { error }
}

fn connected(info: tiktools_tiktok::ConnectionInfo) -> Frame {
    let streakable = info
        .gifts
        .iter()
        .filter(|g| g.streakable)
        .map(|g| g.id.clone())
        .collect();
    Frame::Connected {
        verified_creator: info.verified_creator,
        streakable,
        info: api::ConnectionInfo {
            unique_id: info.unique_id,
            verified_creator: None,
            room_id: info.room_id,
            title: info.title,
            nickname: info.nickname,
            avatar_url: info.avatar_url,
            viewers: info.viewers,
            total_users: info.total_users,
            gifts: info
                .gifts
                .into_iter()
                .map(|g| api::GiftInfo {
                    id: g.id,
                    name: g.name,
                    diamond_count: g.diamond_count,
                    icon_url: g.icon_url,
                    streakable: false,
                })
                .collect(),
        },
    }
}

fn project_base(data: serde_json::Value) -> CanonicalLiveEvent {
    CanonicalLiveEvent::deserialize(&data).unwrap_or(CanonicalLiveEvent::Extension { data })
}

fn project(event: tiktools_tiktok::events::TikToolsEvent) -> io::Result<ProviderEvent> {
    let data = serde_json::to_value(event.base)?;
    // Unprojected topics stay available for diagnostics. Never infer points
    // or automation actions from fields on an unknown topic.
    let base = project_base(data);
    Ok(ProviderEvent {
        base,
        metadata: EventMetadata {
            method: event.metadata.method,
            msg_id: event.metadata.msg_id,
            is_history: event.metadata.is_history,
        },
        gift: event.gift.map(|gift| GiftEnrichment {
            name: gift.name,
            diamond_count: gift.diamond_count,
            streakable: gift.streakable,
            icon_url: gift.icon_url,
        }),
    })
}

use serde::Deserialize;

fn rooms(
    result: Result<
        Vec<tiktools_tiktok::discovery::LiveRoom>,
        tiktools_tiktok::discovery::DiscoveryFailure,
    >,
) -> Frame {
    use api::discovery::{DiscoveryFailure, DiscoveryFailureKind as K, LiveRoom};
    use tiktools_tiktok::discovery::DiscoveryFailureKind as T;
    Frame::Rooms {
        result: result
            .map(|rooms| {
                rooms
                    .into_iter()
                    .map(|r| LiveRoom {
                        unique_id: r.unique_id,
                        room_id: r.room_id,
                        nickname: r.nickname,
                        title: r.title,
                        viewers: r.viewers,
                    })
                    .collect()
            })
            .map_err(|e| DiscoveryFailure {
                message: e.message,
                kind: match e.kind {
                    T::AuthRequired => K::AuthRequired,
                    T::RateLimited => K::RateLimited,
                    T::Transport => K::Transport,
                    T::InvalidResponse => K::InvalidResponse,
                    T::Refused => K::Refused,
                },
            }),
    }
}

#[tokio::main(flavor = "current_thread")]
async fn main() -> io::Result<()> {
    let (mut session, request) = Session::accept(ID).await?;
    let mut client = NativeTikTokClient::default();
    if let Some(data) = std::env::var_os("TIKTOOLS_PROVIDER_DATA") {
        client.share_cooldown(std::path::PathBuf::from(data));
    }
    match request {
        Request::Browse {
            session_cookie,
            keyword,
            offset,
        } => {
            session
                .send(rooms(
                    client
                        .live_channels_page(&session_cookie, &keyword, offset)
                        .await,
                ))
                .await
        }
        Request::Lookup { creator } => {
            session
                .send(
                    client
                        .creator_live_room(&creator)
                        .await
                        .map(|room_id| Frame::Room { room_id })
                        .unwrap_or_else(failure),
                )
                .await
        }
        connect @ (Request::Connect { .. } | Request::Pick { .. }) => {
            stream(session, &client, connect).await
        }
        Request::Subscribe { .. } => {
            session
                .send(Frame::Failure {
                    error: ProviderError::Task("use connect for TikTok LIVE".into()),
                })
                .await
        }
    }
}

struct StreamProjection {
    info: ConnectionInfo,
    waiting_for_initial_event: bool,
    reconnecting: bool,
}

impl StreamProjection {
    fn new(info: ConnectionInfo) -> Self {
        Self {
            info,
            waiting_for_initial_event: true,
            reconnecting: false,
        }
    }

    fn event(&mut self, event: ClientEvent) -> io::Result<Option<(Frame, bool)>> {
        if self.waiting_for_initial_event {
            // The successful startup response was sent explicitly. Drain the
            // queued startup retries and the broadcast copy of Connected.
            if matches!(event, ClientEvent::Connected(_)) {
                self.waiting_for_initial_event = false;
            }
            return Ok(None);
        }
        let ended = matches!(event, ClientEvent::Disconnected { .. });
        let event = match event {
            ClientEvent::Connected(info) => {
                self.info = info.clone();
                self.reconnecting = false;
                return Ok(Some((connected(info), false)));
            }
            ClientEvent::Event(event) => api::ClientEvent::Event(project(event)?),
            ClientEvent::Reconnecting { attempt, delay_ms } => {
                self.reconnecting = true;
                api::ClientEvent::Reconnecting { attempt, delay_ms }
            }
            ClientEvent::Disconnected { reason } => api::ClientEvent::Disconnected { reason },
            ClientEvent::Error { phase, message } => api::ClientEvent::Error {
                phase: match phase {
                    tiktools_tiktok::ErrorPhase::Connect => api::ErrorPhase::Connect,
                    tiktools_tiktok::ErrorPhase::Live => api::ErrorPhase::Live,
                },
                message,
            },
        };
        Ok(Some((
            Frame::Event {
                event: Box::new(event),
            },
            ended,
        )))
    }

    fn recover_after_gap(&mut self, state: ConnectionState) -> Option<Frame> {
        // The initial broadcast marker may have been dropped. The explicit
        // startup frame already established readiness, so continue receiving.
        self.waiting_for_initial_event = false;
        if self.reconnecting && state == ConnectionState::Connected {
            // A reconnect's Connected event may have been dropped as well.
            self.reconnecting = false;
            return Some(connected(self.info.clone()));
        }
        None
    }
}

async fn stream(
    mut session: Session,
    client: &NativeTikTokClient,
    request: Request,
) -> io::Result<()> {
    let events = client.subscribe();
    let closed = Session::closed();
    tokio::pin!(closed);
    let connect = async {
        match request {
            Request::Connect { request } => {
                client
                    .connect_generation(tiktools_tiktok::ConnectRequest {
                        unique_id: request.unique_id,
                        session_cookie: request.session_cookie,
                        room_id: request.room_id,
                    })
                    .await
            }
            Request::Pick { session_cookie } => client.pick_generation(session_cookie).await,
            _ => unreachable!("stream dispatch accepts Connect and Pick"),
        }
    };
    let response = tokio::select! {
        biased;
        () = &mut closed => {
            let _ = client.disconnect_native().await;
            return Ok(());
        }
        result = connect => result,
    };
    let (_, info) = match response {
        Ok(connected) => connected,
        Err(error) => return session.send(failure(error)).await,
    };
    // A lagging broadcast may already have lost Connected. A successful
    // Connect or Pick must always return this response before stream traffic.
    session.send(connected(info.clone())).await?;
    // Host EOF requests retirement. Continue forwarding while the native
    // producer stops. Its ordered Disconnected marker follows all queued data.
    let retire = async {
        closed.await;
        client.disconnect_native().await
    };
    forward_stream(
        StreamProjection::new(info),
        events,
        || client.connection_snapshot().state,
        retire,
        async |frame| session.send(frame).await,
    )
    .await
}

async fn forward_stream(
    mut projection: StreamProjection,
    mut events: tokio::sync::broadcast::Receiver<ClientEvent>,
    state: impl Fn() -> ConnectionState,
    retire: impl std::future::Future<Output = Result<(), TikTokError>>,
    mut send: impl std::ops::AsyncFnMut(Frame) -> io::Result<()>,
) -> io::Result<()> {
    tokio::pin!(retire);
    let mut retired = false;
    loop {
        let next = tokio::select! {
            biased;
            result = &mut retire, if !retired => {
                if let Err(error) = result {
                    return send(failure(error)).await;
                }
                retired = true;
                continue;
            }
            result = events.recv() => result,
        };
        match next {
            Ok(event) => {
                if let Some((frame, ended)) = projection.event(event)? {
                    send(frame).await?;
                    if ended {
                        return Ok(());
                    }
                }
            }
            Err(RecvError::Lagged(lost)) => {
                send(Frame::Gap { lost }).await?;
                if let Some(frame) = projection.recover_after_gap(state()) {
                    send(frame).await?;
                }
            }
            Err(RecvError::Closed) => {
                return send(Frame::Failure {
                    error: ProviderError::Transport("provider event stream interrupted".into()),
                })
                .await;
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn connection_info() -> ConnectionInfo {
        ConnectionInfo {
            unique_id: "tester".into(),
            verified_creator: Some("tester".into()),
            room_id: "123".into(),
            title: String::new(),
            nickname: String::new(),
            avatar_url: None,
            viewers: 0,
            total_users: 0,
            gifts: vec![],
        }
    }

    fn reconnecting() -> ClientEvent {
        ClientEvent::Reconnecting {
            attempt: 1,
            delay_ms: 1_000,
        }
    }

    #[test]
    fn stream_drains_startup_retries_without_a_second_initial_connected_frame() {
        let info = connection_info();
        let mut projection = StreamProjection::new(info.clone());
        assert!(projection.event(reconnecting()).unwrap().is_none());
        assert!(projection
            .event(ClientEvent::Connected(info.clone()))
            .unwrap()
            .is_none());
        assert!(matches!(
            projection.event(reconnecting()).unwrap(),
            Some((Frame::Event { .. }, false))
        ));
        assert!(matches!(
            projection.event(ClientEvent::Connected(info)).unwrap(),
            Some((Frame::Connected { .. }, false))
        ));
    }

    #[tokio::test]
    async fn reports_native_lag_and_still_accepts_queued_events_after_the_initial_marker_is_lost() {
        let info = connection_info();
        let mut projection = StreamProjection::new(info.clone());
        let (tx, mut rx) = tokio::sync::broadcast::channel(2);
        tx.send(ClientEvent::Connected(info.clone())).unwrap();
        tx.send(reconnecting()).unwrap();
        tx.send(ClientEvent::Error {
            phase: tiktools_tiktok::ErrorPhase::Live,
            message: "synthetic error".into(),
        })
        .unwrap();
        let lost = match rx.recv().await {
            Err(RecvError::Lagged(lost)) => lost,
            other => panic!("expected a lagged initial marker, got {other:?}"),
        };
        assert_eq!(lost, 1);
        assert!(projection
            .recover_after_gap(ConnectionState::Connected)
            .is_none());
        assert!(projection
            .event(rx.recv().await.unwrap())
            .unwrap()
            .is_some());
        assert!(projection
            .event(rx.recv().await.unwrap())
            .unwrap()
            .is_some());

        // Once the last forwarded state is reconnecting, restore readiness
        // if the replacement connection's marker falls out of the queue.
        assert!(matches!(
            projection.recover_after_gap(ConnectionState::Connected),
            Some(Frame::Connected { info, .. }) if info.room_id == "123"
        ));
        assert!(projection
            .recover_after_gap(ConnectionState::Connected)
            .is_none());
        drop(tx);
        assert!(matches!(rx.recv().await, Err(RecvError::Closed)));
    }

    #[tokio::test]
    async fn host_eof_drains_queued_events_before_forwarding_the_terminal_marker() {
        let (tx, rx) = tokio::sync::broadcast::channel(4);
        let info = connection_info();
        tx.send(ClientEvent::Connected(info.clone())).unwrap();
        tx.send(reconnecting()).unwrap();
        let retire = async {
            tx.send(ClientEvent::Disconnected {
                reason: "requested".into(),
            })
            .unwrap();
            Ok(())
        };
        let mut frames = Vec::new();
        forward_stream(
            StreamProjection::new(info),
            rx,
            || ConnectionState::Idle,
            retire,
            async |frame| {
                frames.push(frame);
                Ok(())
            },
        )
        .await
        .unwrap();
        assert_eq!(frames.len(), 2);
        assert!(
            matches!(&frames[0], Frame::Event { event } if matches!(event.as_ref(), api::ClientEvent::Reconnecting { .. }))
        );
        assert!(
            matches!(&frames[1], Frame::Event { event } if matches!(event.as_ref(), api::ClientEvent::Disconnected { .. }))
        );
    }

    #[test]
    fn unknown_topics_keep_the_original_normalized_payload() {
        let data = serde_json::json!({
            "type": "future_topic",
            "nested": { "large_id": 9_007_199_254_740_994u64, "values": [false, null] }
        });
        let event = project_base(data.clone());
        assert!(event.user().is_none());
        let frame = serde_json::to_vec(&event).unwrap();
        let decoded: CanonicalLiveEvent = serde_json::from_slice(&frame).unwrap();
        assert_eq!(decoded, CanonicalLiveEvent::Extension { data });
    }

    #[test]
    fn projected_fixtures_keep_their_typed_identity() {
        for (json, expected) in [
            (include_str!("../tests/fixtures/live/gift.json"), "gift"),
            (
                include_str!("../tests/fixtures/live/deep-gift.json"),
                "gift",
            ),
            (
                include_str!("../tests/fixtures/live/chat-inline-emote.json"),
                "chat",
            ),
            (
                include_str!("../tests/fixtures/live/emote-chat.json"),
                "emote_chat",
            ),
        ] {
            let projected = project_base(serde_json::from_str(json).unwrap());
            assert_eq!(serde_json::to_value(projected).unwrap()["type"], expected);
        }
    }
}
