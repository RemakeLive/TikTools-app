//! Shape and bounds validation for provider-supplied live ingest messages.

use tiktools_live::{LiveEventInput, LivePayload, PlatformError, MAX_STREAM_CHARS};

const MAX_TEXT_CHARS: usize = 4096;
const MAX_ID_CHARS: usize = 256;
const MAX_NAME_CHARS: usize = 128;
const MAX_URL_CHARS: usize = 2048;

fn bounded(value: &str, max: usize) -> bool {
    !value.is_empty()
        && value.len() <= max
        && value.trim() == value
        && !value.chars().any(char::is_control)
}

fn optional_bounded(value: &str, max: usize) -> bool {
    value.len() <= max && !value.chars().any(char::is_control)
}

pub(super) fn valid_stream(stream: &str) -> bool {
    bounded(stream, MAX_STREAM_CHARS)
        && stream
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_' | b'.'))
}

fn validate_payload(payload: &LivePayload) -> Result<(), String> {
    match payload {
        LivePayload::Chat { comment } if comment.len() > MAX_TEXT_CHARS => {
            Err("chat comment is too long".into())
        }
        LivePayload::Subscription { tier, .. }
            if tier
                .as_deref()
                .is_some_and(|tier| !optional_bounded(tier, 64)) =>
        {
            Err("invalid subscription tier".into())
        }
        LivePayload::Gift {
            id,
            name,
            count,
            unit,
            amount,
        } => {
            if !bounded(id, 128) || !bounded(name, 128) || !bounded(unit, 64) {
                return Err("invalid gift identity".into());
            }
            if *count == 0 || *count > 1_000_000 {
                return Err("invalid gift count".into());
            }
            if !bounded(amount, 64)
                || !amount
                    .bytes()
                    .all(|byte| byte.is_ascii_digit() || byte == b'.')
            {
                return Err("invalid monetary amount".into());
            }
            Ok(())
        }
        LivePayload::Like { count, .. } | LivePayload::Share { count } => {
            if *count == 0 || *count > 1_000_000 {
                Err("invalid event count".into())
            } else {
                Ok(())
            }
        }
        LivePayload::RoomStats {
            viewers,
            total_users,
        } => {
            if total_users.is_some_and(|total| total < *viewers) {
                Err("room total cannot be below current viewers".into())
            } else {
                Ok(())
            }
        }
        _ => Ok(()),
    }
}

fn validate_user(user: &tiktools_live::ViewerInput) -> Result<(), String> {
    if !bounded(&user.id, MAX_ID_CHARS) {
        return Err("invalid platform user id".into());
    }
    if !optional_bounded(&user.handle, MAX_NAME_CHARS)
        || !optional_bounded(&user.display_name, MAX_NAME_CHARS)
    {
        return Err("invalid platform user display identity".into());
    }
    validate_artwork_url(user.avatar_url.as_deref())
}

fn validate_artwork_url(url: Option<&str>) -> Result<(), String> {
    if url.is_some_and(|url| {
        url.len() > MAX_URL_CHARS
            || url.chars().any(char::is_control)
            || !(url.starts_with("https://") || url.starts_with("http://"))
    }) {
        return Err("invalid platform artwork URL".into());
    }
    Ok(())
}

pub(super) fn validate_channel(channel: &tiktools_live::ChannelInput) -> Result<(), String> {
    if !bounded(&channel.id, MAX_ID_CHARS)
        || !bounded(&channel.handle, MAX_NAME_CHARS)
        || !optional_bounded(&channel.room_id, MAX_ID_CHARS)
    {
        return Err("invalid platform channel identity".into());
    }
    Ok(())
}

pub(super) fn validate_error(error: &PlatformError) -> Result<(), String> {
    if bounded(&error.code, 64) && optional_bounded(&error.message, 512) {
        Ok(())
    } else {
        Err("invalid platform error".into())
    }
}

pub(super) fn validate_event_input(input: &LiveEventInput) -> Result<(), String> {
    if input
        .source_event_id
        .as_deref()
        .is_some_and(|id| !optional_bounded(id, 256))
    {
        return Err("invalid source event id".into());
    }
    if let Some(user) = &input.user {
        validate_user(user)?;
    }
    if input.payload.schema_version() == tiktools_live::EXTENDED_SCHEMA_VERSION {
        if !input
            .source_event_id
            .as_deref()
            .is_some_and(|id| bounded(id, MAX_ID_CHARS))
        {
            return Err("extended LIVE observations require a stable source event ID".into());
        }
        let encoded =
            serde_json::to_vec(&input.payload).map_err(|_| "invalid extended LIVE payload")?;
        if encoded.len() > 32 * 1024 {
            return Err("extended LIVE payload is too large".into());
        }
        match &input.payload {
            LivePayload::LinkMic { data } => {
                for user in &data.linked_users {
                    validate_user(user)?;
                }
            }
            LivePayload::EmoteChat { data } => {
                for emote in &data.emotes {
                    validate_artwork_url(emote.image_url.as_deref())?;
                }
            }
            LivePayload::Envelope { data } => {
                validate_artwork_url(data.send_user_avatar_url.as_deref())?
            }
            LivePayload::RoomNotice { data } => validate_artwork_url(data.icon_url.as_deref())?,
            LivePayload::GoalUpdate { data } => {
                validate_artwork_url(data.contributor_avatar_url.as_deref())?
            }
            _ => {}
        }
    }
    validate_payload(&input.payload)?;
    if input.extensions.len() > 16
        || input
            .extensions
            .keys()
            .any(|key| !bounded(key, 64) || key.starts_with("host") || key.starts_with("tiktools"))
    {
        return Err("invalid platform extension metadata".into());
    }
    Ok(())
}
