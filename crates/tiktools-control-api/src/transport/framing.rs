//! NDJSON line framing, request limits, and response encoding.

use crate::{ApiError, ControlApi, RpcResponse};
use tokio::io::{AsyncWrite, AsyncWriteExt};

/// Ordinary request-line allowance (bytes, including the newline).
pub const MAX_REQUEST_BYTES: usize = 1024 * 1024;

/// Local-Owner methods whose input is a whole document: a complete library
/// transaction, or a backup manifest uploaded from or applied to a local file.
/// Remote gateways keep their own smaller negotiated request allowance.
pub const MAX_OWNER_LIBRARY_PARAMS_BYTES: usize = 8 * 1024 * 1024;
pub const MAX_OWNER_LIBRARY_REQUEST_BYTES: usize = MAX_OWNER_LIBRARY_PARAMS_BYTES + 64 * 1024;

fn has_document_input(method: &str) -> bool {
    matches!(
        method,
        "automation.library.submit"
            | "automation.library.enqueue"
            | "automation.library.preview_live_import"
            | "cloud.backup.createNamed"
            | "cloud.backup.preview"
            | "cloud.backup.restore"
    )
}

pub fn owner_request_bytes(method: &str) -> usize {
    if has_document_input(method) {
        MAX_OWNER_LIBRARY_REQUEST_BYTES
    } else {
        MAX_REQUEST_BYTES
    }
}

pub fn owner_params_bytes(method: &str) -> usize {
    if has_document_input(method) {
        MAX_OWNER_LIBRARY_PARAMS_BYTES
    } else {
        MAX_PARAMS_BYTES
    }
}

/// Local Owner responses carry bounded saved-source reviews plus metadata.
/// This is not a request limit or a remote gateway negotiation allowance.
pub const MAX_OWNER_RESPONSE_BYTES: usize = 8 * 1024 * 1024;

/// Hard cap for the serialized `params` payload of one request.
pub const MAX_PARAMS_BYTES: usize = 256 * 1024;

pub(crate) use remakelive_host::framing::{CappedLine, LineOutcome};

pub(crate) async fn execute_line(api: &ControlApi, line: &[u8]) -> RpcResponse {
    let text = String::from_utf8_lossy(line);
    let trimmed = text.trim();
    if trimmed.is_empty() {
        return RpcResponse::error(
            crate::RpcId::Null,
            ApiError::invalid_params("empty request"),
        );
    }
    match serde_json::from_str::<serde_json::Value>(trimmed) {
        Ok(raw) => {
            let method = raw
                .get("method")
                .and_then(serde_json::Value::as_str)
                .unwrap_or("");
            if line.len() > owner_request_bytes(method) {
                RpcResponse::error(crate::RpcId::extract(&raw), ApiError::too_large())
            } else {
                api.execute_value(&raw).await
            }
        }
        Err(error) => RpcResponse::error(
            crate::RpcId::extract_from_prefix(trimmed),
            ApiError::invalid_params(format!("invalid JSON: {error}")),
        ),
    }
}

pub(crate) async fn write_response<W>(writer: &mut W, response: &RpcResponse) -> std::io::Result<()>
where
    W: AsyncWrite + Unpin,
{
    let mut bytes = serde_json::to_vec(response)
        .unwrap_or_else(|_| b"{\"jsonrpc\":\"2.0\",\"id\":null}".to_vec());
    if bytes.len() >= MAX_OWNER_RESPONSE_BYTES {
        bytes = serde_json::to_vec(&RpcResponse::error(
            response.id.clone(),
            ApiError::new(
                "too_large",
                "local owner response exceeds its bounded size limit",
            ),
        ))
        .map_err(std::io::Error::other)?;
    }
    bytes.push(b'\n');
    writer.write_all(&bytes).await?;
    writer.flush().await
}

/// Writes one JSON-RPC notification line (domain event or event gap).
pub(crate) async fn write_notification<W>(
    writer: &mut W,
    notification: &serde_json::Value,
) -> std::io::Result<()>
where
    W: AsyncWrite + Unpin,
{
    let mut bytes = serde_json::to_vec(notification).unwrap_or_else(|_| b"{}".to_vec());
    if bytes.len() >= MAX_OWNER_RESPONSE_BYTES {
        bytes = serde_json::to_vec(&crate::gap_notification(1)).map_err(std::io::Error::other)?;
    }
    bytes.push(b'\n');
    writer.write_all(&bytes).await?;
    writer.flush().await
}
