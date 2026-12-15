//! Messages are UTF-8 JSON prefixed by a big-endian u32 length. A process
//! handles one query or stream. The host owns its lifetime and generation.
use crate::{
    discovery::{DiscoveryFailure, LiveRoom},
    ClientEvent, ConnectRequest, ConnectionInfo, ProviderError,
};
use serde::{de::DeserializeOwned, Deserialize, Serialize};
use std::io::{self, ErrorKind};
use tokio::io::{AsyncRead, AsyncReadExt, AsyncWrite, AsyncWriteExt};

pub const PROTOCOL: u32 = 1;
pub const MAX_BYTES: usize = 4 * 1024 * 1024;

// Never derive Debug for requests containing credentials.
#[derive(Serialize, Deserialize)]
#[serde(tag = "command", rename_all = "camelCase", deny_unknown_fields)]
pub enum Request {
    Connect {
        request: ConnectRequest,
    },
    Pick {
        session_cookie: String,
    },
    Browse {
        session_cookie: String,
        keyword: String,
        offset: usize,
    },
    Lookup {
        creator: String,
    },
    Subscribe {
        stream: String,
        channel: String,
    },
}

#[derive(Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase", deny_unknown_fields)]
pub enum Frame {
    Hello {
        id: String,
        protocol: u32,
    },
    Connected {
        info: ConnectionInfo,
        verified_creator: Option<String>,
        streakable: Vec<String>,
    },
    Event {
        event: Box<ClientEvent>,
    },
    Rooms {
        result: Result<Vec<LiveRoom>, DiscoveryFailure>,
    },
    Room {
        room_id: Option<String>,
    },
    Ingest {
        batch: crate::live::LiveIngestBatch,
    },
    Failure {
        error: ProviderError,
    },
}

fn invalid() -> io::Error {
    io::Error::new(ErrorKind::InvalidData, "invalid LIVE provider frame")
}

pub async fn read<T: DeserializeOwned>(input: &mut (impl AsyncRead + Unpin)) -> io::Result<T> {
    let len = input.read_u32().await? as usize;
    if !(1..=MAX_BYTES).contains(&len) {
        return Err(invalid());
    }
    let mut buf = vec![0; len];
    input.read_exact(&mut buf).await?;
    serde_json::from_slice(&buf).map_err(|_| invalid())
}

pub async fn write<T: Serialize>(out: &mut (impl AsyncWrite + Unpin), value: &T) -> io::Result<()> {
    let buf = serde_json::to_vec(value).map_err(|_| invalid())?;
    if buf.len() > MAX_BYTES {
        return Err(invalid());
    }
    out.write_u32(buf.len() as u32).await?;
    out.write_all(&buf).await?;
    out.flush().await
}

#[cfg(test)]
mod tests {
    use super::*;
    #[tokio::test]
    async fn rejects_bad_lengths_and_truncation_before_parsing() {
        for bytes in [&[0, 0, 0, 0][..], &[255; 4], &[0, 0, 0, 3, b'{']] {
            assert!(read::<Frame>(&mut &bytes[..]).await.is_err());
        }
    }

    #[tokio::test]
    async fn multiple_frames_keep_boundaries() {
        let mut wire = vec![];
        for n in 0..2 {
            write(
                &mut wire,
                &Frame::Hello {
                    id: n.to_string(),
                    protocol: PROTOCOL,
                },
            )
            .await
            .unwrap();
        }
        let mut input = wire.as_slice();
        for n in 0..2 {
            assert!(
                matches!(read::<Frame>(&mut input).await.unwrap(),Frame::Hello{id,protocol:PROTOCOL} if id==n.to_string())
            );
        }
        assert!(input.is_empty());
    }
}
