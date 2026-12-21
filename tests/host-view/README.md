# Plugin host-view conformance

This smoke uses three separate HTML, CSS and JS files, not an installed
plugin. The browser renders the markup in a closed shadow root. JavaScript
runs in rquickjs under Bubblewrap with isolated namespaces, no inherited
environment or network namespace shared with the host, read-only library
mounts and no app data mounts. Plugin Runtime owns the sandbox policy. Failure to start it fails the test; this repository only passes the worker binary to the driver.
The test checks CSS containment, real keyboard events, persistent script state,
clean shutdown, unsafe markup rejection and no iframe.

Build the dependencies from these revisions merged into their default branches in their own workspaces:

| Repository | Revision | Build |
| --- | --- | --- |
| [JS Runtime #2](https://github.com/RemakeLive/tiktools-js-runtime/pull/2) | fcc132dee30fd32c1cf8741e75ac0b3c50e57b84 | cargo build --locked -p tiktools-js-engine --no-default-features --bin tiktools-view-worker |
| [Plugin Runtime #4](https://github.com/RemakeLive/tiktools-plugin-runtime/pull/4) | 90c1e6c1c2c698836dc592d351dcae06fa12ffe1 | cargo build --locked -p tiktools-plugin-loader --no-default-features --example host_view_roundtrip |
| [Plugin SDK #9](https://github.com/RemakeLive/tiktools-plugin-sdk/pull/9) | 1f035b2006c89612b106fef37e1132893586a1f2 | Bundle the SDK renderer below |

To build the browser script (with the absolute SDK checkout in `SDK`):

```sh
printf '%s\n' \
  "import { prepareHtmlView, buildHtmlGuest } from '$SDK/packages/host-view/src/index.ts';" \
  'Object.assign(globalThis, { TikToolsHostView: { prepareHtmlView, buildHtmlGuest } });' > /tmp/tiktools-view-renderer.ts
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

The guest implements a limited DOM facade (identified elements, input values,
listeners and text updates), not the browser DOM. Full HTML/CSS and script
compatibility, framework runtime/Toolchain integration, and native WebView
acceptance remain open. Bubblewrap is the process boundary; Shadow DOM is
used to contain styles, not as a security sandbox.

## Three input paths

| Mode | Inputs handed to the preview |
| --- | --- |
| `html` | Ready-to-load `panel/index.html`, `style.css`, `script.js`; no compiler runs. |
| `vue-built` | HTML emitted at build time plus bundled JS and extracted CSS. The preview only reads the output directory. |
| `vue-source` | `vue/ui/src/Panel.vue` plus a fixture manifest, passed to the pinned TikTools devkit. The guest returns the initial HTML when started. |

`build-vue.mjs` stages the SFC using TikTools' Vize-based Toolchain and
bundles its output with the vendored Vue runtime. Both Vue modes execute
the compiled SFC inside rquickjs. The adapter intentionally supports this
fixture's synchronous native VNodes and event handlers, not arbitrary Vue
components or the entire browser DOM. Neither path changes the app's
installed-plugin launcher.

The same keyboard flow, state checks, CSS checks, rejection tests and
shutdown checks run in all three modes. [Screenshots](evidence/) show the
final state in real local Chromium (Linux, 720 × 500).
