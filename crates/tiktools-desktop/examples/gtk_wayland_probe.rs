//! Probe: native-Wayland webview via native builder's `build_gtk` in a plain GTK window.
//! Run: GDK_BACKEND=wayland cargo run -p tiktools-desktop --example gtk_wayland_probe
#[cfg(target_os = "linux")]
use gtk::prelude::*;
#[cfg(target_os = "linux")]
use remakelive_webview::{
    dpi::{LogicalPosition, LogicalSize},
    Rect, WebViewBuilder,
};

#[cfg(target_os = "linux")]
fn main() {
    gtk::init().expect("gtk init");
    let window = gtk::Window::new(gtk::WindowType::Toplevel);
    window.set_title("gtk-wayland-probe");
    window.set_default_size(900, 700);
    let fixed = gtk::Fixed::new();
    window.add(&fixed);
    window.show_all();

    let _webview = WebViewBuilder::new()
        .with_url("https://duckduckgo.com/")
        .with_navigation_handler(|url| url == "https://duckduckgo.com/")
        .with_devtools(true)
        .with_bounds(Rect {
            position: LogicalPosition::new(0_i32, 0_i32).into(),
            size: LogicalSize::new(880_u32, 660_u32).into(),
        })
        .build_gtk(&fixed)
        .expect("build_gtk");

    window.connect_destroy(|_| gtk::main_quit());
    gtk::main();
}

#[cfg(not(target_os = "linux"))]
fn main() {
    eprintln!("The GTK Wayland probe is only available on Linux.");
}
