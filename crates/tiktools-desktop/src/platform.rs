//! Small platform seam for UI-thread initialization and WebView event-loop
//! maintenance. Platform conditionals stay here instead of spreading through
//! the core or IPC layers.

use remakelive_webview::windowing::{
    event_loop::{ActiveEventLoop, ControlFlow, EventLoopBuilder},
    window::Window,
};
use remakelive_webview::{WebView, WebViewBuilder};

use std::time::Instant;

pub fn initialize() -> Result<(), Box<dyn std::error::Error>> {
    #[cfg(target_os = "linux")]
    {
        // #517: GDK 3 on Ubuntu 24.04 opens Xlib without calling XInitThreads.
        // native loop only calls it when it later opens its own display, which is too
        // late once GTK has already touched X resources. First window show then
        // dies in Xcursor → XGetDefault → XrmQGetResource → pthread_mutex_lock.
        ensure_xlib_threaded()?;

        // The shell window is GTK-native since the child-window embedding was
        // retired: GTK picks the session backend itself (Wayland when the
        // compositor offers it, X11 otherwise), which is what makes native
        // input, focus and compositing work without XWayland translation.
        configure_webkit_renderer();
        gtk::init()?;
        tracing::debug!(
            display = ?std::env::var_os("DISPLAY"),
            wayland_display = ?std::env::var_os("WAYLAND_DISPLAY"),
            gdk_backend = ?std::env::var_os("GDK_BACKEND"),
            session_type = ?std::env::var_os("XDG_SESSION_TYPE"),
            "Linux desktop display environment"
        );
    }
    Ok(())
}

/// Enable Xlib locking before GTK or native loop open a display.
///
/// Must be the first Xlib entry point in the process. Skips pure Wayland
/// sessions that never set `DISPLAY`. Safe to call again after success.
#[cfg(target_os = "linux")]
pub(crate) fn ensure_xlib_threaded() -> Result<(), Box<dyn std::error::Error>> {
    if !x11_display_is_configured(std::env::var_os("DISPLAY").as_deref()) {
        return Ok(());
    }
    let xlib = x11_dl::xlib::Xlib::open()?;
    // SAFETY: caller has not entered GTK or constructed the native loop event loop.
    // XInitThreads / XrmInitialize take no pointers and only touch Xlib globals.
    unsafe {
        if (xlib.XInitThreads)() == 0 {
            return Err("Xlib could not initialize thread support".into());
        }
        // The #517 crash locks the Xrm database while loading the cursor theme.
        // Initialize the resource manager under the threaded locks we just armed.
        (xlib.XrmInitialize)();
    }
    Ok(())
}

/// Whether `DISPLAY` names a usable X11 server. Empty and unset values mean a
/// Wayland-only (or headless) session that must not load Xlib yet.
#[cfg(target_os = "linux")]
fn x11_display_is_configured(display: Option<&std::ffi::OsStr>) -> bool {
    display.is_some_and(|name| !name.is_empty())
}

/// WebKitGTK renderer policy. WebKitGTK 2.54 composes through DMA-BUF
/// buffers shared with the GPU by default; on drivers whose buffer-sharing
/// path is broken (reported across NVIDIA and uncommon AMD parts) the frames
/// never present, so the window only repaints when a resize or unminimize
/// damages it wholesale. Forcing the shared-memory transport keeps the
/// composited renderer — measured within a few ms of the hardware transport
/// upstream — while dropping the driver-dependent buffer sharing. Never
/// override an explicit operator choice: any of the renderer variables being
/// set means the user already picked a policy. Must run before `gtk::init`
/// so the WebKitWebProcess children inherit it.
#[cfg(target_os = "linux")]
fn configure_webkit_renderer() {
    const RENDERER_VARS: [&str; 4] = [
        "WEBKIT_DMABUF_RENDERER_FORCE_SHM",
        "WEBKIT_DISABLE_DMABUF_RENDERER",
        "WEBKIT_DISABLE_COMPOSITING_MODE",
        "WEBKIT_FORCE_COMPOSITING_MODE",
    ];
    if RENDERER_VARS
        .iter()
        .any(|name| std::env::var_os(name).is_some())
    {
        return;
    }
    std::env::set_var("WEBKIT_DMABUF_RENDERER_FORCE_SHM", "1");
    // GPU rendering is the default again: the skia CPU fallback only ever
    // worked around the broken X11 child-window compositing, which no longer
    // exists — on the native GTK shell the GL pipeline is the well-trodden
    // path and measured dramatically faster even on weak GPUs (CPU rasterization
    // of the full app UI saturates small CPUs). Hosts with genuinely broken
    // GL drivers can still opt into CPU rendering explicitly.
    if std::env::var_os("TIKTOOLS_WEBKIT_CPU").is_some() {
        std::env::set_var("WEBKIT_SKIA_ENABLE_CPU_RENDERING", "1");
    }
    tracing::debug!(
        "forcing WebKitGTK shared-memory transport; set TIKTOOLS_WEBKIT_CPU=1 for software rendering or any WEBKIT_* variable to override"
    );
}

pub fn configure_event_loop<T>(_builder: &mut EventLoopBuilder<T>) {
    // Linux owns no native loop windows (the shell is native GTK), so the loop
    // backend GTK picks is irrelevant to rendering or input.
}

#[cfg(test)]
pub fn pump() {
    #[cfg(target_os = "linux")]
    for _ in 0..64 {
        if !gtk::events_pending() {
            break;
        }
        gtk::main_iteration_do(false);
    }
}

/// The native host waits on GLib's main context on Linux (and the native
/// event queue elsewhere). No fixed-rate GTK polling is required. A real
/// application deadline is scheduled separately so watchdogs still fire
/// even if the page, tray and producer are all idle.
pub fn prepare_for_wait(event_loop: &ActiveEventLoop, deadline: Option<Instant>) {
    event_loop.set_control_flow(deadline.map_or(ControlFlow::Wait, ControlFlow::WaitUntil));
}

pub fn earliest_deadline(candidates: impl IntoIterator<Item = Option<Instant>>) -> Option<Instant> {
    candidates.into_iter().flatten().min()
}

/// Host action for an OS window focus transition. WebKitGTK child windows do
/// not always track window focus on X11: without an explicit re-focus, a
/// field can keep its `:focus` visuals while keyboard focus (caret, typing)
/// never returns to the page.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum WindowFocusAction {
    /// Move keyboard focus into the page.
    FocusWebview,
    /// Keep DOM focus untouched (browser parity); the transition is only logged.
    Preserve,
}

/// Pure policy behind the `WindowEvent::Focused` arms: focus gains move
/// keyboard focus into the WebView, focus losses preserve DOM focus so the
/// user's place (caret, selection, focused field) survives window switches.
pub fn window_focus_action(gained: bool) -> WindowFocusAction {
    if gained {
        WindowFocusAction::FocusWebview
    } else {
        WindowFocusAction::Preserve
    }
}

pub fn build_webview(
    builder: WebViewBuilder<'_>,
    window: &Window,
) -> remakelive_webview::Result<WebView> {
    // `build_as_child` is supported by native WebView on Windows, macOS, and Linux/X11.
    // Keeping this call in one platform seam leaves a later Linux Tao/GTK
    // implementation isolated from the core and IPC crates.
    remakelive_webview::child(builder, window)
}

/// Round-trips the GDK display after a WebView drop on Linux. Call it on
/// the UI thread, synchronously, between the WebView drop and the return
/// to the event loop (or the native loop window drop).
///
/// native WebView builds child WebViews with their own X11 container window, which
/// `WebView::drop` destroys on GDK's connection, while native loop destroys the
/// parent window in `Window::drop` on its own connection. The parent
/// destroy flushes first (still inside native loop's event poll) and recursively
/// kills the not-yet-destroyed container; the container destroy then fails
/// with BadWindow on GDK's display, and native loop's process-global Xlib error
/// hook files that foreign error into native loop's own slot with no display
/// check. The next `check_errors` (IME focus when focus reverts to the
/// surviving window) panics with "Failed to focus input context".
///
/// The round-trip forces the container destroy to execute while native loop's
/// parent destroy is still sitting in its unflushed buffer, so the parent
/// destroy later finds an already-dead child and stays silent. Safe
/// without GTK (headless tests): the gtk-rs bindings panic when touched
/// before `gtk::init`, so uninitialized processes skip the round-trip.
pub fn sync_gtk_display() {
    #[cfg(target_os = "linux")]
    if gtk::is_initialized() {
        if let Some(display) = gtk::gdk::Display::default() {
            display.sync();
        }
    }
}

/// Stop the native WebView 0.57 GTK IPC signal before releasing its WebView owner.
/// native WebView's script-message-received closure captures a strong WebView; the
/// WebView owns the UserContentManager that owns that closure. GTK widget
/// destroy alone did not retire renderer children in the 100-cycle reproducer.
/// Unregistering a JS handler does not disconnect the GObject signal.
/// Disconnect only that signal, on this private manager, at terminal teardown.
/// This never destroys a native window or changes the child/sync/parent order.
pub(crate) fn prepare_webview_teardown(webview: &WebView) -> u64 {
    #[cfg(target_os = "linux")]
    {
        #[cfg(test)]
        if std::env::var_os("TIKTOOLS_NATIVE_SMOKE_RETAIN_IPC").is_some() {
            return 0;
        }
        let disconnected = webview.disconnect_ipc();
        DISCONNECTED_IPC_HANDLERS.fetch_add(disconnected, std::sync::atomic::Ordering::Relaxed);
        disconnected
    }
    #[cfg(not(target_os = "linux"))]
    {
        let _ = webview;
        0
    }
}

static DISCONNECTED_IPC_HANDLERS: std::sync::atomic::AtomicU64 =
    std::sync::atomic::AtomicU64::new(0);
static RETAINED_EXTERNAL_HANDLES: std::sync::atomic::AtomicU64 =
    std::sync::atomic::AtomicU64::new(0);

pub(crate) fn record_external_destroy() {
    RETAINED_EXTERNAL_HANDLES.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
}

pub(crate) fn native_lifecycle_diagnostics() -> serde_json::Value {
    serde_json::json!({
        "disconnectedIpcHandlers": DISCONNECTED_IPC_HANDLERS.load(std::sync::atomic::Ordering::Relaxed),
        "nativeBrokerAdmissions": crate::event::native_admissions(),
        "retainedExternalHandles": RETAINED_EXTERNAL_HANDLES.load(std::sync::atomic::Ordering::Relaxed),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn wait_tracks_only_the_earliest_real_deadline() {
        let now = Instant::now();
        let later = now + std::time::Duration::from_secs(10);
        let sooner = now + std::time::Duration::from_secs(5);
        assert_eq!(
            earliest_deadline([None, Some(later), Some(sooner)]),
            Some(sooner)
        );
        assert_eq!(earliest_deadline([None, None]), None);
        assert_eq!(earliest_deadline([Some(now), Some(later)]), Some(now));
    }

    #[cfg(target_os = "linux")]
    #[test]
    #[ignore = "requires an isolated X11 display"]
    fn native_idle_wait_and_deadline_wake_without_polling() {
        use remakelive_webview::windowing::{
            application::ApplicationHandler,
            event_loop::{EventLoop, EventLoopProxy},
        };
        use std::time::Duration;

        struct App {
            proxy: EventLoopProxy<u8>,
            started: Instant,
            deadline: Instant,
            wake_count: usize,
            got_native: bool,
            got_worker: bool,
            hit_deadline: bool,
        }
        impl ApplicationHandler<u8> for App {
            fn resumed(&mut self, _: &ActiveEventLoop) {
                let proxy = self.proxy.clone();
                gtk::glib::timeout_add_local_once(Duration::from_millis(350), move || {
                    proxy.send_event(1).unwrap();
                });
                let proxy = self.proxy.clone();
                std::thread::spawn(move || {
                    std::thread::sleep(Duration::from_millis(700));
                    proxy.send_event(2).unwrap();
                });
            }
            fn user_event(&mut self, _: &ActiveEventLoop, e: u8) {
                match e {
                    1 => self.got_native = true,
                    2 => self.got_worker = true,
                    _ => unreachable!(),
                }
            }
            fn about_to_wait(&mut self, event_loop: &ActiveEventLoop) {
                self.wake_count += 1;
                if Instant::now() >= self.deadline {
                    self.hit_deadline = true;
                    event_loop.exit();
                } else {
                    prepare_for_wait(event_loop, Some(self.deadline));
                }
            }
        }
        crate::platform::initialize().unwrap();
        let loop_ = EventLoop::<u8>::with_user_event().build().unwrap();
        let start = Instant::now();
        let mut app = App {
            proxy: loop_.create_proxy(),
            started: start,
            deadline: start + Duration::from_millis(1500),
            wake_count: 0,
            got_native: false,
            got_worker: false,
            hit_deadline: false,
        };
        loop_.run_app(&mut app).unwrap();
        assert!(app.got_native && app.got_worker && app.hit_deadline);
        assert!(app.started.elapsed() >= Duration::from_millis(1500));
        // Old 100ms periodic dispatch adds ~15 turns; native callbacks and
        // timeout should instead require only a handful. Leave room for GTK
        // initialization sources on the runner.
        assert!(
            app.wake_count < 15,
            "unexpected idle wake count: {}",
            app.wake_count
        );
        eprintln!("NATIVE_EVENT_WAIT_OK turns={}", app.wake_count);
    }

    #[test]
    fn window_focus_gain_moves_keyboard_focus_into_the_webview() {
        assert_eq!(window_focus_action(true), WindowFocusAction::FocusWebview);
    }

    #[test]
    fn window_focus_loss_preserves_dom_focus() {
        assert_eq!(window_focus_action(false), WindowFocusAction::Preserve);
    }

    #[test]
    fn gtk_display_sync_is_safe_without_gtk() {
        // The teardown paths call this unconditionally; headless test runs
        // never initialize GTK, so this must be a silent no-op there.
        sync_gtk_display();
    }

    #[cfg(target_os = "linux")]
    #[test]
    fn x11_display_config_rejects_missing_or_empty_names() {
        assert!(!x11_display_is_configured(None));
        assert!(!x11_display_is_configured(Some(std::ffi::OsStr::new(""))));
        assert!(x11_display_is_configured(Some(std::ffi::OsStr::new(":0"))));
        assert!(x11_display_is_configured(Some(std::ffi::OsStr::new(":1"))));
    }
}
