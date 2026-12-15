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
use tiktools_tiktok::{ClientEvent, NativeTikTokClient, TikTokError};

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
    let mut events = client.subscribe();
    let response = match request {
        Request::Browse {
            session_cookie,
            keyword,
            offset,
        } => {
            return session
                .send(rooms(
                    client
                        .live_channels_page(&session_cookie, &keyword, offset)
                        .await,
                ))
                .await
        }
        Request::Lookup { creator } => {
            return session
                .send(
                    client
                        .creator_live_room(&creator)
                        .await
                        .map(|room_id| Frame::Room { room_id })
                        .unwrap_or_else(failure),
                )
                .await
        }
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
        Request::Subscribe { .. } => {
            return session
                .send(Frame::Failure {
                    error: ProviderError::Task("use connect for TikTok LIVE".into()),
                })
                .await
        }
    };
    if let Err(error) = response {
        return session.send(failure(error)).await;
    }
    // The native client publishes Connected before returning. Consume that
    // ordered stream once instead of replaying the connection response.
    let mut started = false;
    let closed = Session::closed();
    tokio::pin!(closed);
    loop {
        let next = tokio::select! {
            () = &mut closed => {
                let _ = client.disconnect_native().await;
                return Ok(());
            }
            result = events.recv() => result,
        };
        let event = match next {
            Ok(evt) => evt,
            Err(_) => {
                return session
                    .send(Frame::Failure {
                        error: ProviderError::Transport("provider event stream interrupted".into()),
                    })
                    .await
            }
        };
        let ended = matches!(event, ClientEvent::Disconnected { .. });
        let event = match event {
            ClientEvent::Connected(info) => {
                session.send(connected(info)).await?;
                started = true;
                continue;
            }
            _ if !started => continue,
            ClientEvent::Event(event) => api::ClientEvent::Event(project(event)?),
            ClientEvent::Reconnecting { attempt, delay_ms } => {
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
        session
            .send(Frame::Event {
                event: Box::new(event),
            })
            .await?;
        if ended {
            return Ok(());
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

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
