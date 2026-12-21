//! The event loop owns the window, but must never wait on the invocation
//! gate. Only one document page is eligible. Coalesce duplicate opens and
//! discard verification on close, including a close followed by a reopen.
use super::{ActiveEventLoop, DesktopCommand, DesktopEvent, Handle, PluginUiHost, PluginUiWindows};
use tiktools_core::control::{PluginUiTarget, WidgetSession};
use tokio::sync::oneshot;

pub(super) type Prepared = (PluginUiTarget, Option<WidgetSession>);

enum Intent {
    Open,
    Closed,
    Reopen,
}

pub(super) struct Pending {
    plugin: String,
    page: String,
    intent: Intent,
    result: oneshot::Receiver<Result<Prepared, String>>,
}

fn verify(
    runtime: &Handle,
    check: impl FnOnce() -> Result<Prepared, String> + Send + 'static,
    wake: impl FnOnce() + Send + 'static,
) -> oneshot::Receiver<Result<Prepared, String>> {
    let (send, receive) = oneshot::channel();
    let worker = runtime.spawn_blocking(check);
    runtime.spawn(async move {
        if let Ok(session) = worker.await {
            let _ = send.send(session);
        } else {
            drop(send);
        }
        wake();
    });
    receive
}

impl PluginUiWindows {
    pub(super) fn prepare(&mut self, host: PluginUiHost<'_>, plugin: String, page: String) {
        if let Some(pending) = &mut self.preparing {
            if matches!(pending.intent, Intent::Closed) {
                pending.intent = Intent::Reopen;
            }
            return;
        }
        let core = host.core.clone();
        let proxy = host.proxy.clone();
        let (id, name) = (plugin.clone(), page.clone());
        let result = verify(
            host.runtime,
            move || {
                let target = core
                    .plugin_ui_target(&id, &name)
                    .map_err(|e| e.to_string())?;
                let session = core.widget_session(&id, &name, &target.directory);
                if session.is_some()
                    && (target.asset_root != target.directory.join("ui")
                        || target.entry_file != "index.html")
                {
                    return Err("plugin page changed during verification".into());
                }
                Ok((target, session))
            },
            move || {
                let _ = proxy.send_event(DesktopEvent::Command(DesktopCommand::WidgetPrepared));
            },
        );
        self.preparing = Some(Pending {
            plugin,
            page,
            intent: Intent::Open,
            result,
        });
    }

    pub(super) fn cancel_preparation(&mut self, plugin: &str, page: Option<&str>) {
        if let Some(pending) = self.preparing.as_mut().filter(|pending| {
            pending.plugin == plugin && page.is_none_or(|page| pending.page == page)
        }) {
            pending.intent = Intent::Closed;
        }
    }

    pub(crate) fn finish_preparation(
        &mut self,
        event_loop: &ActiveEventLoop,
        host: PluginUiHost<'_>,
    ) -> Result<bool, String> {
        let Some(mut pending) = self.preparing.take() else {
            return Ok(false);
        };
        match pending.intent {
            Intent::Closed => Ok(false),
            Intent::Reopen => self.open(event_loop, host, &pending.plugin, &pending.page),
            Intent::Open => {
                let prepared = pending
                    .result
                    .try_recv()
                    .map_err(|_| "document verification worker failed")??;
                self.open_inner(
                    event_loop,
                    host,
                    &pending.plugin,
                    &pending.page,
                    Some(prepared),
                )
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::Duration;

    #[tokio::test]
    async fn verification_never_blocks_event_dispatch_and_wakes_after_completion() {
        let (started, waiting) = oneshot::channel();
        let (release, gate) = std::sync::mpsc::channel();
        let (wake, resumed) = oneshot::channel();
        let limit = Duration::from_secs(3);
        let mut result = verify(
            &Handle::current(),
            move || {
                started.send(std::thread::current().id()).unwrap();
                gate.recv_timeout(limit).unwrap();
                Err("unavailable".into())
            },
            move || wake.send(()).unwrap(),
        );
        let worker = tokio::time::timeout(limit, waiting).await.unwrap().unwrap();
        assert_ne!(worker, std::thread::current().id());
        assert!(matches!(
            result.try_recv(),
            Err(oneshot::error::TryRecvError::Empty)
        ));
        release.send(()).unwrap();
        tokio::time::timeout(limit, resumed).await.unwrap().unwrap();
        assert_eq!(
            result.try_recv().unwrap().err().as_deref(),
            Some("unavailable")
        );
    }

    #[test]
    fn owner_close_discards_pending_verification() {
        let mut windows = PluginUiWindows {
            preparing: Some(Pending {
                plugin: "owner".into(),
                page: "page".into(),
                intent: Intent::Open,
                result: oneshot::channel().1,
            }),
            ..Default::default()
        };
        windows.close_plugin("other");
        windows.close("owner", "other");
        assert!(matches!(
            windows.preparing.as_ref().unwrap().intent,
            Intent::Open
        ));
        windows.close_plugin("owner");
        assert!(matches!(
            windows.preparing.as_ref().unwrap().intent,
            Intent::Closed
        ));
    }
}
