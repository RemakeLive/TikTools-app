//! Main WebView construction and physical bounds, shared by initial startup and recovery.
//! Navigation policy and custom asset protocols remain identical.

use super::super::DesktopApp;
use super::bridge::MainIpcBridge;
#[cfg(not(target_os = "linux"))]
use crate::platform;
#[cfg(not(target_os = "linux"))]
use remakelive_webview::dpi::{
    PhysicalPosition as NativePhysicalPosition, PhysicalSize as NativePhysicalSize,
};
#[cfg(not(target_os = "linux"))]
use remakelive_webview::windowing::{dpi::PhysicalSize, window::Window};
#[cfg(not(target_os = "linux"))]
use remakelive_webview::Rect;
use remakelive_webview::{PageLoadEvent, WebViewBuilder};
use std::sync::atomic::Ordering;

const UPDATE_RELEASES_URL: &str = "https://github.com/RemakeLive/remakelive-studio/releases";

fn is_update_releases_url(url: &str) -> bool {
    url == UPDATE_RELEASES_URL
}

impl DesktopApp {
    /// Builds the main frontend WebView as a child of `window` on the UI
    /// thread. The frontend URL, navigation policy, IPC bridge and asset
    /// protocols are identical for the first load and every recreate, so a
    /// recovered WebView never escapes the allowed origin and never touches
    /// `AppCore` or user data (only the WebView handle is rebuilt).
    /// Shared frontend WebView configuration: bridge, navigation policy,
    /// asset protocols and URL are identical on every platform; only the
    /// terminal embedding differs (native child window vs GTK widget).
    fn main_webview_builder(&mut self) -> Result<remakelive_webview::WebViewBuilder<'_>, String> {
        let bridge = MainIpcBridge::new(self);
        let owner_gate = crate::webview::OwnerIpcGate::new()?;
        let page_emitter = self.emitter.clone();
        let navigation_frontend = self.frontend.clone();
        #[cfg(target_os = "linux")]
        let manager_assets = self.frontend.manager_asset_server();
        #[cfg(target_os = "linux")]
        let manager_available = manager_assets.is_some();
        #[cfg(all(test, feature = "live-benchmark"))]
        let base_builder = match self.benchmark_context.as_mut() {
            // Isolate benchmark cookies/localStorage/cache from the user's app.
            Some(context) => WebViewBuilder::new_with_web_context(context),
            None => WebViewBuilder::new(),
        };
        #[cfg(not(all(test, feature = "live-benchmark")))]
        let base_builder = WebViewBuilder::new();
        let mut builder = base_builder
            .with_devtools(cfg!(debug_assertions) || cfg!(feature = "devtools"))
            .with_focused(false)
            .with_autoplay(true)
            // Page-focused shortcuts (F5/Ctrl+R reload, F12/Ctrl+Shift+I
            // inspector): on Linux the child WebView holds keyboard focus,
            // so the native loop window never sees these keys. The script reloads
            // in-page and asks the host for the inspector.
            .with_owner_initialization_script(owner_gate.initialization_script())
            .with_owner_initialization_script(crate::webview::MAIN_INIT_SCRIPT)
            .with_owner_initialization_script("window.__tiktools_remote_client_available__ = false;")
            .with_navigation_handler(move |url| {
                #[cfg(target_os = "linux")]
                if manager_available && url == crate::webview::MANAGER_FRAME_URL {
                    return true;
                }
                if is_update_releases_url(&url) {
                    if let Err(error) = crate::app::open_browser(UPDATE_RELEASES_URL) {
                        tracing::warn!(%error, "could not open the application release page");
                    }
                    return false;
                }
                // Plugin asset URLs load inline frames in the plugin tabs;
                // installation is enforced per request by the asset server.
                let allowed = navigation_frontend.allows_navigation(&url)
                    || crate::plugin_webview::assets::allows_plugin_navigation(&url);
                if !allowed {
                    tracing::warn!(url = %url, "blocked WebView navigation outside the application frontend");
                }
                allowed
            })
            .with_new_window_req_handler(move |url, _features| {
                tracing::debug!(url = %url, "blocked WebView new-window request");
                remakelive_webview::NewWindowResponse::Deny
            })
            // Anchor downloads (the rule-profile export, plugin asset
            // dumps) surface through WebKit's download signal, which
            // the native engine only wires up when a handler is registered. Without
            // this, `download`-attribute clicks in the WebView fail
            // silently: the blob URL is never written anywhere.
            .with_download_started_handler(move |url, destination| {
                tracing::debug!(
                    url = %url,
                    destination = %destination.display(),
                    "WebView download started"
                );
                true
            })
            .with_on_page_load_handler(move |event, url| {
                match event {
                    PageLoadEvent::Started => {
                        page_emitter.advance_generation();
                        tracing::info!(url = %url, generation = page_emitter.generation.load(Ordering::Acquire), "WebView navigation Started");
                    }
                    PageLoadEvent::Finished => {
                        tracing::info!(url = %url, "WebView navigation Finished; waiting for frontend-ready");
                    }
                }
            });
        #[cfg(feature = "cloud-auth")]
        {
            builder = builder.with_owner_initialization_script(
                "if (window.top === window && window.__tiktoolsOwnerIpc) window.__tiktoolsWebAccountAvailable = true;",
            );
            if tiktools_core::cloud_account::custom_sync_server() {
                builder = builder.with_owner_initialization_script(
                    "if (window.top === window && window.__tiktoolsOwnerIpc) window.__tiktoolsCustomSyncAvailable = true;",
                );
            }
        }
        // WebKitGTK can attribute a subframe message to the top-level URI.
        // Require the main-frame capability as well as the selected origin.
        let ipc_frontend = self.frontend.clone();
        builder = remakelive_webview::request_bridge(builder, move |request| {
            if !ipc_frontend.allows_owner_ipc(&request.uri().to_string()) {
                return;
            }
            if let Some(message) = owner_gate.authorize(request.body()) {
                bridge.handle(message);
            }
        });

        #[cfg(target_os = "linux")]
        if let Some(manager) = manager_assets {
            builder = builder
                .with_owner_initialization_script(
                    "if (window.top === window && window.origin === 'tiktools://app') window.__tiktoolsManagerAvailable = true;",
                )
                .with_custom_protocol(
                    crate::webview::MANAGER_ASSET_SCHEME.to_owned(),
                    move |_id, request| manager.respond(request),
                );
        }

        if let Some(assets) = self.frontend.asset_server() {
            builder = builder.with_custom_protocol("tiktools".to_owned(), move |_id, request| {
                assets.respond(request)
            });
        }
        // Plugin UI assets for the inline tab frames, in dev and packaged
        // builds alike (the main document URL is irrelevant: the scheme is
        // registered on the WebView itself).
        let plugin_assets = crate::plugin_webview::assets::SharedPluginAssetServer::new(
            self.core.clone(),
            &self.frontend,
        );
        builder = builder.with_custom_protocol(
            crate::plugin_webview::assets::PLUGIN_ASSET_SCHEME.to_owned(),
            move |_id, request| {
                #[cfg(test)]
                let path = request.uri().path().to_owned();
                let response = plugin_assets.respond(request);
                #[cfg(test)]
                tracing::debug!(%path, status = %response.status(), "native inline asset response");
                response
            },
        );
        builder = builder.with_url(self.frontend.url().as_str());
        tracing::debug!(
            url = %self.frontend.url(),
            "creating RemakeLive Studio frontend WebView"
        );
        Ok(builder)
    }

    /// Native-Wayland embedding: the webview is a regular GTK widget added to
    /// the shell's container. No bounds are passed, so the native engine uses plain
    /// `container.add` and GTK layout resizes the widget with the window —
    /// there is no manual bounds management on this platform at all.
    #[cfg(target_os = "linux")]
    pub(super) fn build_main_webview_gtk(
        &mut self,
        container: &gtk::Box,
    ) -> Result<remakelive_webview::WebView, String> {
        remakelive_webview::gtk(self.main_webview_builder()?, container)
            .map_err(|error| format!("could not create native WebView: {error}"))
    }

    #[cfg(not(target_os = "linux"))]
    pub(super) fn build_main_webview(
        &mut self,
        window: &Window,
    ) -> Result<remakelive_webview::WebView, String> {
        let initial_size = window.inner_size();
        let builder = self.main_webview_builder()?.with_bounds(Rect {
            position: NativePhysicalPosition::new(0, 0),
            size: NativePhysicalSize::new(initial_size.width.max(1), initial_size.height.max(1)),
        });
        platform::build_webview(builder, window)
            .map_err(|error| format!("could not create native WebView: {error}"))
    }

    #[cfg(not(target_os = "linux"))]
    pub(super) fn resize_webview(&self, size: PhysicalSize<u32>) {
        let Some(webview) = self.webview.as_ref() else {
            return;
        };
        let bounds = Rect {
            position: NativePhysicalPosition::new(0, 0),
            size: NativePhysicalSize::new(size.width.max(1), size.height.max(1)),
        };
        if let Err(error) = webview.set_bounds(bounds) {
            tracing::debug!(%error, "could not resize WebView");
        }
    }
}

#[cfg(test)]
mod update_release_link_tests {
    use super::*;

    #[test]
    fn only_the_fixed_release_page_opens_externally() {
        assert!(is_update_releases_url(UPDATE_RELEASES_URL));
        for url in [
            "http://github.com/RemakeLive/remakelive-studio/releases",
            "https://github.com/RemakeLive/remakelive-studio/releases?next=evil",
            "https://github.com.evil.example/RemakeLive/remakelive-studio/releases",
            "https://github.com/RemakeLive/remakelive-studio/releases/other",
        ] {
            assert!(!is_update_releases_url(url));
        }
    }
}
