# Web API Lab (local only)

This example is driven from TikTools' normal plugin page in the
`host-view-local` Vite mode. The plugin descriptor is supplied by the
Playwright host fixture; no plugin is installed. The view uses the external
Plugin SDK and the JavaScript runs in the real sandboxed rquickjs process
through Plugin Runtime. The application does not execute guest JavaScript and
does not expose a generic host API. Nothing is registered in the normal build.

Run Vite with `TIKTOOLS_WEB_PORT=3317 bun x --no-install vite --mode host-view-local`.
Set absolute paths in `LOCAL_HOST_VIEW_RENDERER`, `LOCAL_HOST_VIEW_DRIVER`
and `LOCAL_HOST_VIEW_WORKER` as in ../README.md, then run
`bun x --no-install playwright test -c tests/host-view/local-cutover.config.ts`.

The three route cases (legacy schema-v3, declarative, webview) must render the
same example without an iframe, accept real keyboard/form input, update the
visible output, and close the process when navigating away. These cases
demonstrate routing, not an automatic migration of existing manifests.

The example distinguishes tested language features and DOM operations from
global presence probes. The Promise constructor may be present even though
the current worker protocol does not support asynchronous jobs.
No direct guest networking, storage, media, or host DOM is provided. An
eventual capability needs an explicit broker contract and tests.

## Isolated and integrated web modes

A web descriptor may request `ui.renderMode` locally. An omitted value means
`iframe`; an integrated request without an iframe entry is unavailable if
the host cannot activate it. This local branch does not yet extend the
canonical Rust SDK manifest or installed-package host admission.

The Playwright harness can enable one statically bundled and trusted Vue
sample. It exercises the real browser DOM without loading any installed
package JavaScript in the parent. A manifest request alone, including one
with the same sample ID, stays isolated. The package approval policy has
unit coverage for identity matching and revisions, but this harness does
not create or persist a production approval.

## First-party migration inventory

At plugins-example-tiktools revision `047795718bfe66de255157ab3e7fcd9533145e14`,
three distributed plugins have custom web UI:

- Remote Control: prove status and controlled start/stop on disposable
  loopback state; do not enroll real devices in tests.
- SonicBoom Server and TTS: prove settings, actions, locale/theme, teardown,
  queue behavior and actual playback in the packaged Linux app.

Peak and REPO have legacy declarative connection screens. Test their
replacement separately before removal. The eight other packages do not
declare a UI and need no render-mode change. The Twitch web sample in the
app is not one of these distributed packages.

### Developer command

Run `bun scripts/task.ts plugin-ui-lab --mode=both --headed` to watch the
two acceptance flows in Chromium; omit `--headed` to run headless. Select
`--mode=iframe` or `--mode=integrated` to run just that flow. The command
starts its own loopback-only Vite server and operates on mock host data
and the checked-in fixture, not installed plugin code. It does not
modify any verification policy. An integrated request that is not
verified still loads its iframe entry with a non-blocking status notice.
