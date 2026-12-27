//! Probe the #517 crash path: GTK window realize under a live native loop X11 loop
//! after Xcursor/Xft resources are loaded. Exit 0 means the shell show path
//! survived XrmQGetResource.
//!
//! Run under an X11 display with an Xcursor theme in xrdb, for example:
//! `bash tests/shell/x11-realize-probe.sh`

#[cfg(target_os = "linux")]
use std::sync::atomic::{AtomicBool, Ordering};

#[cfg(target_os = "linux")]
use gtk::prelude::*;
#[cfg(target_os = "linux")]
use remakelive_webview::windowing::{
    application::ApplicationHandler,
    event::WindowEvent,
    event_loop::{ActiveEventLoop, ControlFlow, EventLoop},
    window::WindowId,
};

#[cfg(target_os = "linux")]
fn main() {
    ensure_xlib_threaded().expect("Xlib thread init");
    gtk::init().expect("gtk init");

    let window = gtk::Window::new(gtk::WindowType::Toplevel);
    window.set_title("tiktools-x11-realize-probe");
    window.set_default_size(640, 480);
    window.set_visible(false);

    let event_loop = EventLoop::new().expect("native event loop");
    let mut app = ProbeApp {
        window: Some(window),
        shown: AtomicBool::new(false),
    };
    event_loop.run_app(&mut app).expect("run probe");
    assert!(
        app.shown.load(Ordering::SeqCst),
        "GTK window must realize before the probe exits"
    );
    eprintln!("X11_REALIZE_PROBE_OK");
}

/// Mirrors `platform::ensure_xlib_threaded` for this binary-only example.
#[cfg(target_os = "linux")]
fn ensure_xlib_threaded() -> Result<(), Box<dyn std::error::Error>> {
    if !std::env::var_os("DISPLAY").is_some_and(|name| !name.is_empty()) {
        return Err("DISPLAY is required for the X11 realize probe".into());
    }
    let xlib = x11_dl::xlib::Xlib::open()?;
    // SAFETY: first Xlib calls in this process.
    unsafe {
        if (xlib.XInitThreads)() == 0 {
            return Err("Xlib could not initialize thread support".into());
        }
        (xlib.XrmInitialize)();
    }
    Ok(())
}

#[cfg(target_os = "linux")]
struct ProbeApp {
    window: Option<gtk::Window>,
    shown: AtomicBool,
}

#[cfg(target_os = "linux")]
impl ApplicationHandler for ProbeApp {
    fn resumed(&mut self, event_loop: &ActiveEventLoop) {
        self.show_gtk_window(event_loop);
    }

    fn window_event(
        &mut self,
        _event_loop: &ActiveEventLoop,
        _window_id: WindowId,
        _event: WindowEvent,
    ) {
    }

    fn about_to_wait(&mut self, event_loop: &ActiveEventLoop) {
        self.show_gtk_window(event_loop);
        while gtk::events_pending() {
            gtk::main_iteration_do(false);
        }
        if self.shown.load(Ordering::SeqCst) {
            event_loop.exit();
        } else {
            event_loop.set_control_flow(ControlFlow::Poll);
        }
    }
}

#[cfg(target_os = "linux")]
impl ProbeApp {
    fn show_gtk_window(&mut self, _event_loop: &ActiveEventLoop) {
        if self.shown.load(Ordering::SeqCst) {
            return;
        }
        let Some(window) = self.window.take() else {
            return;
        };
        // #517 site: realize while native loop owns an X11 connection.
        window.set_visible(true);
        window.present();
        self.shown.store(true, Ordering::SeqCst);
    }
}

#[cfg(not(target_os = "linux"))]
fn main() {
    eprintln!("The X11 realize probe is only available on Linux.");
    std::process::exit(2);
}
