use std::io::{ErrorKind, Result};
use tokio::io::AsyncRead;

#[path = "http_frame.rs"]
mod http_frame;
use http_frame::{BODY_LIMIT, HEADER_LIMIT};

pub(super) async fn read_request(
    reader: impl AsyncRead + Unpin,
) -> Result<tiktools_route_stub::ParsedRequest> {
    let raw = http_frame::read_frame(reader).await?;
    Ok(tiktools_route_stub::parse_request(&raw))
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
