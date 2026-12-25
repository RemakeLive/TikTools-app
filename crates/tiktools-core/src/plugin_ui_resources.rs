//! Host-provided plugin UI resources embedded for every plugin asset
//! server (desktop `tiktools-plugin://` and the local-web dev adapter).
//!
//! These bytes live in core so both transports serve identical
//! `__tiktools/` resources: the vendored Vue runtime and the compiled
//! first-party `@tiktools/plugin-ui` browser modules. They are host
//! resources rather than plugin-package dependencies so isolated pages can
//! use the supported broker, tour, icon, guide, DOM-kit and JSX-runtime
//! APIs without a bundler or network access. Rebuild the modules from
//! the pinned `@tiktools/plugin-ui` package with `bun scripts/build/build-plugin-ui-host-resources.ts`
//! whenever the broker protocol or kit changes; the Vue runtime is vendored
//! from the `vue` workspace dependency and bumped deliberately with it.

use std::path::Path;

/// Vue runtime (`vue.esm-browser.prod.js`, MIT) embedded so compiled
/// single-file components can resolve their bare `vue` imports through an
/// import map without any network access.
pub const VUE_RUNTIME_BYTES: &[u8] = include_bytes!("../vendor/vue.esm-browser.prod.js");

/// Broker client (`@tiktools/plugin-ui` broker module, MIT) compiled to a
/// single ES module so no-build plugins can talk to the host without
/// bundling.
pub const BROKER_CLIENT_BYTES: &[u8] = include_bytes!("../vendor/broker.js");

/// Strict plugin-page policy for the desktop plugin asset protocol: no
/// network, no subframes, no plugins, and no form navigation. Page scripts
/// and styles load only from the plugin asset protocol; audio previews may
/// stream from loopback. The server, not the plugin document, owns this
/// boundary, so frames can allow scripted form controls while actual form
/// navigation remains impossible.
pub const PLUGIN_CONTENT_SECURITY_POLICY: &str = concat!(
    "default-src 'none'; ",
    "base-uri 'none'; ",
    "object-src 'none'; ",
    "frame-ancestors tiktools://app http://tiktools.app http://tiktools.localhost http://127.0.0.1:* http://localhost:*; ",
    "frame-src 'none'; ",
    "form-action 'none'; ",
    "script-src tiktools-plugin: http://tiktools-plugin.app; ",
    "style-src tiktools-plugin: http://tiktools-plugin.app 'unsafe-inline'; ",
    "img-src tiktools-plugin: http://tiktools-plugin.app data:; ",
    "font-src tiktools-plugin: http://tiktools-plugin.app data:; ",
    "media-src tiktools-plugin: http://tiktools-plugin.app blob: http://localhost:* http://127.0.0.1:*; ",
    "connect-src 'none'"
);

const PLUGIN_UI_BROKER_BYTES: &[u8] = include_bytes!("../vendor/plugin-ui/broker.js");
const PLUGIN_UI_GUIDES_BYTES: &[u8] = include_bytes!("../vendor/plugin-ui/guides.js");
const PLUGIN_UI_ICONS_BYTES: &[u8] = include_bytes!("../vendor/plugin-ui/icons.js");
const PLUGIN_UI_KIT_BYTES: &[u8] = include_bytes!("../vendor/plugin-ui/kit.js");
const PLUGIN_UI_JSX_RUNTIME_BYTES: &[u8] = include_bytes!("../vendor/plugin-ui/jsx-runtime.js");
const PLUGIN_UI_STYLES_BYTES: &[u8] = include_bytes!("../vendor/plugin-ui/styles.js");
const PLUGIN_UI_TOUR_BYTES: &[u8] = include_bytes!("../vendor/plugin-ui/tour.js");
const PLUGIN_UI_UTILITY_BYTES: &[u8] = include_bytes!("../vendor/plugin-ui/utility.generated.js");
const PLUGIN_UI_KIT_CSS_BYTES: &[u8] = include_bytes!("../vendor/plugin-ui/kit.css");

/// Embedded bytes for a `plugin-ui/<module>` host resource, when the
/// relative path names one of the vendored first-party modules.
pub fn plugin_ui_module_bytes(relative: &Path) -> Option<&'static [u8]> {
    // Desktop rebuilds the resource path from components, using native
    // separators. Match the directory as a Path on both supported platforms.
    match relative.strip_prefix("plugin-ui").ok()?.to_str()? {
        "broker.js" => Some(PLUGIN_UI_BROKER_BYTES),
        "guides.js" => Some(PLUGIN_UI_GUIDES_BYTES),
        "icons.js" => Some(PLUGIN_UI_ICONS_BYTES),
        "kit.js" => Some(PLUGIN_UI_KIT_BYTES),
        "jsx-runtime.js" => Some(PLUGIN_UI_JSX_RUNTIME_BYTES),
        "styles.js" => Some(PLUGIN_UI_STYLES_BYTES),
        "tour.js" => Some(PLUGIN_UI_TOUR_BYTES),
        "utility.generated.js" => Some(PLUGIN_UI_UTILITY_BYTES),
        "kit.css" => Some(PLUGIN_UI_KIT_CSS_BYTES),
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn hosted_ui_uses_native_path_components_and_exact_module_names() {
        let directory = Path::new("plugin-ui");
        for path in [directory.join("broker.js"), "plugin-ui/broker.js".into()] {
            assert_eq!(plugin_ui_module_bytes(&path), Some(PLUGIN_UI_BROKER_BYTES));
        }
        for path in [
            "broker.js",
            "other/broker.js",
            "plugin-ui/nested/broker.js",
            "plugin-ui/../broker.js",
        ] {
            assert!(plugin_ui_module_bytes(Path::new(path)).is_none());
        }
    }
}
