//! Bounded HTTP/1 fixtures support one UTF-8 request per connection.
use std::io::{Error, ErrorKind, Result};
use tokio::io::{AsyncBufReadExt, AsyncRead, AsyncReadExt, BufReader};

const HEADER_LIMIT: usize = 16 * 1024;
const BODY_LIMIT: usize = 8 * 1024 * 1024;

pub(super) async fn read_request(
    reader: impl AsyncRead + Unpin,
) -> Result<tiktools_route_stub::ParsedRequest> {
    let mut input = BufReader::new(reader);
    let mut bytes = Vec::new();
    let invalid = |message| Error::new(ErrorKind::InvalidData, message);
    let mut length = None;
    loop {
        let start = bytes.len();
        let mut bounded = (&mut input).take((HEADER_LIMIT + 1 - start) as u64);
        if bounded.read_until(b'\n', &mut bytes).await? == 0 {
            return Err(ErrorKind::UnexpectedEof.into());
        }
        if bytes.len() > HEADER_LIMIT {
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
    if length > BODY_LIMIT {
        return Err(invalid("HTTP fixture body too large"));
    }
    let start = bytes.len();
    bytes.resize(start + length, 0);
    input.read_exact(&mut bytes[start..]).await?;
    let raw = std::str::from_utf8(&bytes).map_err(|_| invalid("invalid request encoding"))?;
    Ok(tiktools_route_stub::parse_request(raw))
}

#[tokio::test]
async fn fragmented_headers_and_large_body_are_complete_without_waiting_for_eof() {
    use tokio::io::AsyncWriteExt;
    let (mut tx, rx) = tokio::io::duplex(7);
    let body = "ñ".repeat(20_000);
    let send = async {
        tx.write_all(
            format!(
                "POST /data?q=1 HTTP/1.1\r\ncOnTeNt-LeNgTh: {}\r\n\r\n",
                body.len()
            )
            .as_bytes(),
        )
        .await
        .unwrap();
        tx.write_all(body.as_bytes()).await.unwrap();
    };
    let ((), request) = tokio::join!(send, read_request(rx));
    let request = request.unwrap();
    assert_eq!(request.path, "/data");
    assert_eq!(request.query, "q=1");
    assert_eq!(request.body, body);
}

#[tokio::test]
async fn premature_eof_and_unsupported_or_oversized_requests_fail_explicitly() {
    for input in [
        "GET / HTTP/1.1\r\n",
        "POST / HTTP/1.1\r\nContent-Length: 2\r\n\r\nx",
    ] {
        assert_eq!(
            read_request(input.as_bytes()).await.unwrap_err().kind(),
            ErrorKind::UnexpectedEof
        );
    }
    for header in [
        "X: ".to_owned() + &"a".repeat(HEADER_LIMIT),
        format!("Content-Length: {}", BODY_LIMIT + 1),
        "Transfer-Encoding: chunked".into(),
        "Content-Length: bad".into(),
        "Content-Length: 0\r\nContent-Length: 1".into(),
    ] {
        let raw = format!("POST / HTTP/1.1\r\n{header}\r\n\r\n");
        assert_eq!(
            read_request(raw.as_bytes()).await.unwrap_err().kind(),
            ErrorKind::InvalidData
        );
    }
}
