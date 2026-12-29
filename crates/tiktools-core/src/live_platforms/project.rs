//! Projection of accepted live envelopes into automation and feed payloads.

use serde::Serialize;
use serde_json::{json, Map, Value};
use tiktools_live::{
    identity_key, LiveEnvelope, LivePayload, PlatformSessionSnapshot, SCHEMA_VERSION,
};

fn observed_data(data: &impl Serialize) -> Value {
    serde_json::to_value(data).expect("typed LIVE observation must serialize")
}

fn automation_user(
    platform: &str,
    id: &str,
    display_name: &str,
    avatar_url: Option<&str>,
) -> Value {
    json!({
        "userId": id,
        "uniqueId": identity_key(platform, id),
        "nickname": display_name,
        "avatarUrl": avatar_url,
        "secUid": "",
    })
}

fn gift_message(event: &LiveEnvelope) -> Option<&str> {
    event
        .extensions
        .get("giftMessage")?
        .as_str()
        .filter(|s| !s.trim().is_empty() && s.len() <= 2048 && !s.contains('\0'))
}

fn automation_data(event: &LiveEnvelope) -> Value {
    let mut data = match &event.payload {
        LivePayload::Chat { comment } => json!({
            "comment": comment,
            "emotes": event.extensions.get("chatEmotes").and_then(Value::as_array).map(Vec::as_slice).unwrap_or_default(),
        }),
        LivePayload::Follow => json!({"action":1,"followCount":0,"shareCount":0}),
        LivePayload::Subscription {
            tier,
            months,
            gifted,
        } => crate::live_events::subscription_fields(json!({
            "tier":tier,
            "months":months,
            "gifted":gifted,
        })),
        LivePayload::Gift {
            id,
            name,
            count,
            unit,
            amount,
        } => json!({
            "giftId":id,
            "giftName":name,
            "diamondCount":0,
            "repeatCount":count,
            "comboCount":count,
            "groupId":"",
            "repeatEnd":true,
            "streakable":false,
            "unit":unit,
            "amount":amount,
        }),
        LivePayload::Like { count, total } => json!({
            "count":count,
            "total":total.unwrap_or(*count),
        }),
        LivePayload::Share { count } => json!({"action":2,"followCount":0,"shareCount":count}),
        LivePayload::Join => json!({"action":0,"memberCount":0}),
        LivePayload::RoomStats {
            viewers,
            total_users,
        } => json!({
            "viewers":viewers,
            "totalUsers":total_users.unwrap_or(*viewers),
            "popularity":0,
            "anonymous":0,
        }),
        LivePayload::EmoteChat { data } => observed_data(data),
        LivePayload::Repost { data } | LivePayload::Social { data } => observed_data(data),
        LivePayload::Envelope { data } => {
            let mut data = observed_data(data);
            data["roomId"] = json!(event.channel.room_id);
            data
        }
        LivePayload::Control { data } => observed_data(data),
        LivePayload::Question { data } => observed_data(data),
        LivePayload::RoomPin { data } => observed_data(data),
        LivePayload::RoomNotice { data } => observed_data(data),
        LivePayload::Banner { data } => observed_data(data),
        LivePayload::GoalUpdate { data } => observed_data(data),
        LivePayload::LinkMic { data } => {
            let mut projected = observed_data(data);
            if !data.linked_users.is_empty() {
                projected["linkedUsers"] = Value::Array(
                    data.linked_users
                        .iter()
                        .map(|user| {
                            automation_user(
                                &event.platform,
                                &user.id,
                                if user.display_name.is_empty() {
                                    &user.handle
                                } else {
                                    &user.display_name
                                },
                                user.avatar_url.as_deref(),
                            )
                        })
                        .collect(),
                );
            }
            projected
        }
        LivePayload::Connected | LivePayload::Disconnected => json!({
            "uniqueId": identity_key(&event.platform, &event.channel.id),
            "roomId": event.channel.room_id,
        }),
    };
    if let Some(object) = data.as_object_mut() {
        if matches!(event.payload, LivePayload::Gift { .. }) {
            if let Some(note) = gift_message(event) {
                object.insert("comment".into(), json!(note));
            }
        }
        object.insert("method".into(), json!(event.payload.event_type()));
        object.insert(
            "msgId".into(),
            json!(event.source_event_id.as_deref().unwrap_or("")),
        );
        object.insert("isHistory".into(), json!(event.is_history));
    }
    data
}

pub(super) fn ui_event(event: &LiveEnvelope, correlation: &str) -> Option<Value> {
    let user = event.user.as_ref();
    if user.is_none() && event.payload.schema_version() == SCHEMA_VERSION {
        return None;
    }
    let (kind, text, key, params) = match &event.payload {
        LivePayload::Chat { comment } => (
            "chat",
            comment.clone(),
            "chatMessage",
            json!({"comment":comment}),
        ),
        LivePayload::Gift {
            name,
            count,
            unit,
            amount,
            ..
        } => (
            "gift",
            format!("sent {count}× {name} ({amount} {unit})"),
            "platformGiftSent",
            json!({"count":count,"giftName":name,"amount":amount,"unit":unit}),
        ),
        LivePayload::Subscription { .. } => (
            "member",
            "subscribed".to_owned(),
            "platformSubscribed",
            json!({}),
        ),
        LivePayload::Follow => (
            "social",
            "followed the creator".to_owned(),
            "followedCreator",
            json!({}),
        ),
        LivePayload::Share { .. } => (
            "social",
            "shared the live".to_owned(),
            "sharedLive",
            json!({}),
        ),
        LivePayload::Join => (
            "member",
            "joined the live".to_owned(),
            "joinedLive",
            json!({}),
        ),
        LivePayload::Like { count, .. } => (
            "like",
            format!("sent {count} likes"),
            "likeSent",
            json!({"count":count}),
        ),
        LivePayload::EmoteChat { .. } => {
            ("chat", String::new(), "chatMessage", json!({"comment":""}))
        }
        LivePayload::Repost { .. } => ("social", "reposted".into(), "reposted", json!({})),
        LivePayload::Social { .. } => (
            "social",
            "performed a social action".into(),
            "socialAction",
            json!({}),
        ),
        LivePayload::Envelope { data } => (
            "envelope",
            "sent a red envelope".into(),
            "envelopeSent",
            json!({"diamondCount":data.diamond_count,"peopleCount":data.people_count}),
        ),
        LivePayload::Control { data } => (
            "control",
            crate::live_events::control_feed_text(
                &data.kind,
                &data.tips,
                &data.float_text,
                &data.perception_audience_text,
            ),
            "control",
            json!({"kind":data.kind,"action":data.action}),
        ),
        LivePayload::Question { data } => (
            "question",
            data.content.clone(),
            "questionMessage",
            json!({"content":data.content}),
        ),
        LivePayload::RoomPin { data } => (
            "room_pin",
            "updated a pinned message".into(),
            "roomPin",
            json!({"action":data.action,"pinMsgId":data.pin_msg_id}),
        ),
        LivePayload::RoomNotice { data } => (
            "room_notice",
            data.content.clone(),
            "roomNotice",
            json!({"content":data.content}),
        ),
        LivePayload::Banner { data } => {
            let content = if data.display_text.is_empty() {
                &data.describe
            } else {
                &data.display_text
            };
            (
                "banner",
                content.clone(),
                "banner",
                json!({"content":content}),
            )
        }
        LivePayload::GoalUpdate { data } => (
            "goal_update",
            data.goal_description.clone(),
            "goalUpdate",
            json!({"contributeCount":data.contribute_count,"contributeScore":data.contribute_score}),
        ),
        LivePayload::LinkMic { data } => (
            "link_mic",
            data.tips.clone(),
            "linkMic",
            json!({"messageType":data.message_type,"matchType":data.match_type}),
        ),
        _ => return None,
    };
    let creator = identity_key(&event.platform, &event.channel.id);
    let mut ui = json!({
        "kind":kind,
        "author":user.map_or_else(|| creator.clone(), |user| user.key()),
        "nickname":user.map_or(event.channel.handle.as_str(), |user| user.display_name.as_str()),
        "avatarUrl":user.and_then(|user| user.avatar_url.as_deref()),
        "text":text,
        "platform":event.platform,
        "sourceType":event.payload.event_type(),
        "msgId":event.source_event_id,
        "roomId":event.channel.room_id,
        "creatorId":creator,
        "correlationId":correlation,
        "isHistory":event.is_history,
        "i18nKey":key,
        "i18nParams":params,
    });
    if matches!(event.payload, LivePayload::Chat { .. }) {
        if let Some(Value::Array(entries)) = event.extensions.get("chatEmotes") {
            let mut emotes = entries.clone();
            for emote in &mut emotes {
                emote["source"] = json!("provider");
            }
            ui["emotes"] = Value::Array(emotes);
        }
    }
    if let LivePayload::Gift {
        id,
        name,
        count,
        unit,
        amount,
    } = &event.payload
    {
        if let Some(note) = gift_message(event) {
            ui["i18nParams"]["comment"] = json!(note);
            ui["text"] = json!(format!("{text} · {note}"));
        }
        ui["giftDetails"] = json!({
            "giftId":id,
            "name":name,
            "count":count,
            "diamonds":0,
            "unit":unit,
            "amount":amount,
            "streakable":false,
        });
    }
    if let LivePayload::EmoteChat { data } = &event.payload {
        ui["emotes"] = observed_data(&data.emotes);
    }
    if let (LivePayload::Like { count, .. }, Some(user)) = (&event.payload, user) {
        ui["likeCount"] = json!(count);
        ui["likeViewerKey"] = json!(user.key());
    }
    Some(ui)
}

pub(super) fn automation_envelope(event: &LiveEnvelope, event_id: &str) -> Value {
    let topic = event.payload.event_type();
    let data = automation_data(event);
    let user = event.user.as_ref().map(|user| {
        automation_user(
            &event.platform,
            &user.id,
            &user.display_name,
            user.avatar_url.as_deref(),
        )
    });
    json!({
        "id":event_id,
        "type":topic,
        "timestamp":event.occurred_at,
        "connectionId":event.connection_id,
        "sessionId":event.session_id,
        "creator":{
            "uniqueId":identity_key(&event.platform,&event.channel.id),
            "roomId":event.channel.room_id,
        },
        "user":user,
        "data":data,
        "platform":event.platform,
        "sourceEventId":event.source_event_id,
        "extensions":event.extensions,
    })
}

pub(super) fn system_envelope(
    session: &PlatformSessionSnapshot,
    payload: LivePayload,
) -> Option<LiveEnvelope> {
    let now = if matches!(payload, LivePayload::Connected) {
        session.started_at
    } else {
        tiktools_live::now_millis()
    };
    Some(LiveEnvelope {
        schema_version: SCHEMA_VERSION,
        platform: session.platform.clone(),
        connection_id: session.connection_id.clone(),
        session_id: session.session_id.clone(),
        channel: session.channel.clone()?,
        source_event_id: None,
        occurred_at: now,
        received_at: now,
        is_history: false,
        user: None,
        payload,
        extensions: Map::new(),
    })
}
