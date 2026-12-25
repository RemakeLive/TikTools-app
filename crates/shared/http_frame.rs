//! Bounded HTTP/1 fixtures support one UTF-8 request per connection.
use std::io::{Error, ErrorKind, Result};
use tokio::io::{AsyncBufReadExt, AsyncRead, AsyncReadExt, BufReader};

pub(super) const HEADER_LIMIT: usize = 16 * 1024;
pub(super) const BODY_LIMIT: usize = 8 * 1024 * 1024;

pub(super) async fn read_frame(reader: impl AsyncRead + Unpin) -> Result<String> {
    read_bounded(reader, HEADER_LIMIT, BODY_LIMIT).await
}

pub(super) async fn read_bounded(
    reader: impl AsyncRead + Unpin,
    header_limit: usize,
    body_limit: usize,
) -> Result<String> {
    let mut input = BufReader::new(reader);
    let mut bytes = Vec::new();
    let invalid = |message| Error::new(ErrorKind::InvalidData, message);
    let mut length = None;
    loop {
        let start = bytes.len();
        let mut bounded = (&mut input).take((header_limit + 1 - start) as u64);
        if bounded.read_until(b'\n', &mut bytes).await? == 0 {
            return Err(ErrorKind::UnexpectedEof.into());
        }
        if bytes.len() > header_limit {
            return Err(invalid("HTTP fixture headers too large"));
        }
        let line = std::str::from_utf8(&bytes[start..]).map_err(|_| invalid("invalid header"))?;
        if line == "\r\n" {
            break;
        }
        if let Some((name, value)) = line.split_once(':') {
            if name.trim().eq_ignore_ascii_case("transfer-encoding") {
                return Err(invalid("unsupported transfer encoding"));
            }
            if name.trim().eq_ignore_ascii_case("content-length") {
                if length.is_some() {
                    return Err(invalid("multiple content lengths"));
                }
                length = Some(
                    value
                        .trim()
                        .parse::<usize>()
                        .map_err(|_| invalid("invalid content length"))?,
                );
            }
        }
    }
    let length = length.unwrap_or(0);
    if length > body_limit {
        return Err(invalid("HTTP fixture body too large"));
    }
    let start = bytes.len();
    bytes.resize(start + length, 0);
    input.read_exact(&mut bytes[start..]).await?;
    String::from_utf8(bytes).map_err(|_| invalid("invalid request encoding"))
}
