# Plugin host-view conformance

This smoke uses a trusted generic counter, not an installed plugin. Chromium
renders the SDK view and sends a real click through the Plugin Runtime session
to the existing rquickjs engine in a child process. It verifies the state
change, focus retention, clean shutdown and no iframe in the test document.

Build the dependencies from these review revisions in their own workspaces:

| Repository | Revision | Build |
| --- | --- | --- |
| [JS Runtime #2](https://github.com/RemakeLive/tiktools-js-runtime/pull/2) | a5cf6538e9fe070ddcd167af81564bb8c0797905 | cargo build --locked -p tiktools-js-engine --no-default-features --bin tiktools-view-worker |
| [Plugin Runtime #4](https://github.com/RemakeLive/tiktools-plugin-runtime/pull/4) | 12a61f1a65f47d414da9bfa9a3a0d255bb5f0ed1 | cargo build --locked -p tiktools-plugin-loader --no-default-features --example host_view_roundtrip |
| [Plugin SDK #9](https://github.com/RemakeLive/tiktools-plugin-sdk/pull/9) | e5c29157ce3eac0fc813149c5091fd2024632eab | Bundle the SDK renderer below |

To build the browser script (with the SDK checkout in `SDK`):

```sh
{ cat "$SDK/packages/host-view/src/index.ts"; printf '\n%s\n'   'Object.assign(globalThis, { TikToolsHostView: { createHostView } });'; } > /tmp/tiktools-view-renderer.ts
bun build /tmp/tiktools-view-renderer.ts --target browser --format iife --outfile /tmp/tiktools-view-renderer.js
```

Run from the TikTools repository after installing its web test dependencies
and the matching Playwright Chromium (or set `HOST_VIEW_BROWSER` to a local
Chromium executable):

```sh
node tests/host-view/smoke.mjs   /absolute/path/host_view_roundtrip /absolute/path/tiktools-view-worker   /tmp/tiktools-view-renderer.js
```

There is intentionally no installed-plugin activation in this change.
Production gating still requires signed/prebuilt worker distribution,
manifest negotiation with an iframe fallback, a scoped SDK capability bridge,
and packaged WebView verification. This does not claim arbitrary Vue/HTML,
OS sandboxing, or playback parity.
