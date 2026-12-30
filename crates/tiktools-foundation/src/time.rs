//! Unix wall-clock timestamps. Use Instant instead for elapsed time.
use std::time::{Duration, SystemTime, UNIX_EPOCH};

fn since_epoch() -> Duration {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
}

pub fn now_secs() -> u64 {
    since_epoch().as_secs()
}

pub fn now_secs_signed() -> i64 {
    now_secs().min(i64::MAX as u64) as i64
}

pub fn now_millis() -> u64 {
    since_epoch().as_millis().min(u64::MAX as u128) as u64
}

pub fn now_millis_signed() -> i64 {
    now_millis().min(i64::MAX as u64) as i64
}

/// Millisecond timestamp suitable for a JavaScript Number on the wire.
pub fn now_millis_js() -> i64 {
    now_millis_signed().min(9_007_199_254_740_991)
}
