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
