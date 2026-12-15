//! Minimal provider process entry point. Standard output is reserved for IPC.
#![forbid(unsafe_code)]
pub use api::frame::{Frame, Request};
use std::io;
pub use tiktools_provider_api as api;
use tokio::io::{stdin, stdout, Stdout};

pub struct Session {
    output: Stdout,
}
impl Session {
    pub async fn accept(id: &str) -> io::Result<(Self, Request)> {
        let mut session = Self { output: stdout() };
        session
            .send(Frame::Hello {
                id: id.into(),
                protocol: api::frame::PROTOCOL,
            })
            .await?;
        let request = api::frame::read(&mut stdin()).await?;
        Ok((session, request))
    }
    /// Wait for the host to close the request pipe. Call after accepting
    /// a stream, alongside the event loop. Protocol v1 has one request.
    pub async fn closed() {
        use tokio::io::AsyncReadExt;
        let _ = stdin().read_u8().await;
    }
    pub async fn send(&mut self, frame: Frame) -> io::Result<()> {
        api::frame::write(&mut self.output, &frame).await
    }
    pub async fn ingest(
        &mut self,
        messages: Vec<api::live::PlatformIngestMessage>,
    ) -> io::Result<()> {
        if messages.len() > api::live::MAX_BATCH_MESSAGES || messages.is_empty() {
            return Err(io::Error::new(
                io::ErrorKind::InvalidInput,
                "invalid batch size",
            ));
        }
        self.send(Frame::Ingest {
            batch: api::live::LiveIngestBatch::new(messages),
        })
        .await
    }
}
