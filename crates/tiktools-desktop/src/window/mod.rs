mod domain_events;
pub(crate) mod ipc;
mod lifecycle;
#[cfg(all(test, feature = "live-benchmark"))]
mod live_benchmark;
pub(crate) mod outbox;
pub(crate) mod projection;
mod provider_releases;
pub(crate) mod reload;
#[cfg(test)]
mod smoke;
#[cfg(test)]
mod tests;

use crate::event::DesktopEvent;
use crate::tray::TrayController;
use crate::webview::FrontendSource;
use outbox::WebviewOutbox;
use remakelive_webview::windowing::event_loop::EventLoopProxy;
use remakelive_webview::WebView;
use std::path::PathBuf;
use std::sync::atomic::AtomicBool;
use std::sync::Arc;
use std::time::{Duration, Instant};
use tiktools_control_api::ControlApi;
use tiktools_core::ipc::IpcRouter;
use tiktools_core::AppCore;
use tokio::runtime::Handle;

pub struct DesktopApp {
    window: Option<crate::shell::ShellWindow>,
    webview: Option<WebView>,
    #[cfg(all(test, feature = "live-benchmark"))]
    benchmark_context: Option<remakelive_webview::WebContext>,
    core: Arc<AppCore>,
    router: Arc<IpcRouter>,
    control: Arc<ControlApi>,
    frontend: FrontendSource,
    runtime: Handle,
    proxy: EventLoopProxy<DesktopEvent>,
    tray: Option<TrayController>,
    pending_host_messages: WebviewOutbox,
    pending_batch: Option<ipc::PendingBatch>,
    page_ready: bool,
    reload: reload::MainReloadSupervisor,
    emitter: Arc<crate::event::EventLoopEmitter>,
    domain_mailbox: Arc<std::sync::Mutex<outbox::ForwardMailbox>>,
    shutting_down: bool,
    startup_state: StartupState,
    startup_deadline: Option<Instant>,
    pending_activation: bool,
    /// Shared with the native WebView IPC handler: while set, inbound RPC is
    /// rejected with a transport failure instead of queueing work for a
    /// dead page. Cleared when the reloaded page handshakes.
    webview_failed: Arc<AtomicBool>,
    /// A reload/recreate is waiting for the fresh page's handshake, which
    /// recovers the failed transport (see `frontend_ready`).
    reload_pending: bool,
    log_path: PathBuf,
    ui_generation: u64,
    diagnostics_at: Instant,
    diagnostic_logging: bool,
    plugin_ui: crate::plugin_webview::PluginUiWindows,
    pending_update: Option<(tiktools_core::app_update::InstallPlan, bool)>,
    update_ready_for_handoff: bool,
    /// Locale of the user who accepted the one-shot restart prompt.
    restart_requested: Option<String>,
    native_menu: NativeMenuState,
    /// Live Win32 menu bar. Muda detaches the menu when this handle drops, so
    /// replacement deliberately drops the old handle before attaching the new one.
    #[cfg(target_os = "windows")]
    windows_menu: Option<muda::Menu>,
}

#[derive(Default)]
struct NativeMenuState {
    /// Last accepted frontend model, reused when the shell window is recreated.
    model: Option<serde_json::Value>,
    sequence: u64,
}

impl NativeMenuState {
    fn accept(
        &mut self,
        generation: u64,
        current_generation: u64,
        sequence: u64,
        menus: &serde_json::Value,
    ) -> Option<bool> {
        if generation != current_generation || sequence <= self.sequence {
            return None;
        }
        self.sequence = sequence;
        let model_changed = self.model.as_ref() != Some(menus);
        if model_changed {
            self.model = Some(menus.clone());
        }
        Some(model_changed)
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum StartupState {
    Initializing,
    WebViewLoading,
    Ready,
    Failed,
    ShuttingDown,
}

/// How long the hidden window waits for the `frontend-ready` IPC before
/// reporting a startup failure. The deadline bounds total startup time; on
/// Linux the loop still wakes every pump interval inside it (see
/// `platform::prepare_for_startup_wait`) so GTK/WebKit keeps progressing.
const FRONTEND_STARTUP_TIMEOUT: Duration = Duration::from_secs(10);
