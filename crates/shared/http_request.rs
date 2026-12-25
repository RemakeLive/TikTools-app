use std::io::{ErrorKind, Result};
use tokio::io::AsyncRead;

#[path = "http_frame.rs"]
mod http_frame;
use http_frame::{BODY_LIMIT, HEADER_LIMIT};

pub(crate) async fn read_bounded(
    reader: impl AsyncRead + Unpin,
    header_limit: usize,
    body_limit: usize,
) -> Result<String> {
    http_frame::read_bounded(reader, header_limit, body_limit).await
}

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

#[tokio::test]
async fn per_fixture_limits_apply_before_reading_a_declared_body() {
    let head = "PUT / HTTP/1.1\r\nContent-Length: 3\r\n\r\n";
    let raw = format!("{head}abc");
    assert_eq!(
        read_bounded(raw.as_bytes(), head.len(), 3).await.unwrap(),
        raw
    );
    for (headers, body) in [(head.len() - 1, 3), (head.len(), 2)] {
        let error = read_bounded(head.as_bytes(), headers, body)
            .await
            .unwrap_err();
        assert_eq!(error.kind(), ErrorKind::InvalidData);
    }
}
