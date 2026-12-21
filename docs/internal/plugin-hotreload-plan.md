# Plugin webview hot-reload — plan and implementation status

Status: the lifecycle and development UI reload paths are implemented. The
historical problem statement is retained below for context. Automated coverage
of the complete frame reload path has not been established, so this plan stays
active until that behavior is verified.

## Original problem

An open plugin frame needed a fresh document after a plugin process restart or
a development UI rebuild. The broker handshake is tied to the running process
generation. Manual reload remains available from the plugin page.

## Phase 2 — authoritative lifecycle push (implemented)

Investigation revealed the pipeline already existed end-to-end:
`DomainEvent::PluginStarted { plugin_id }` publishes on every start path
(enable, direct start, `plugins.restart`'s stop+start), the control
channel fans it out as the `plugin.started` topic, and the frontend
already subscribed to it for behavior refreshes. No Rust changes were
needed. `PluginPage.vue` now subscribes directly and reloads the frame
at the exact moment the process is genuinely up — the readiness polling
was deleted. The behavior-projection `running` watcher stays as cheap
insurance for start paths that might not publish (crash recovery), and
all reload signals coalesce into one remount per second.

## Phase 3 — dev-loop file watching (implemented)

- New `DomainEvent::PluginUiChanged` (topic `plugin.ui-changed`,
  reliable lane) plus control method `plugins.ui-changed` — advisory
  only, no runtime transition, validated against the plugin registry.
- `scripts/lib/dev-control.ts`: minimal newline-delimited JSON-RPC
  client for the control socket (the protocol is NDJSON; verified live
  against a running host). Never throws on an absent host.
- `scripts/lib/dev-ui-watch.ts`: chokidar watch over each webview
  plugin's `ui/` tree (excluding dist/node_modules) in the external
  checkout. Changes debounce 400 ms per plugin, rebuilds serialize
  (2-CPU machines), the dist output re-stages into `.dev-plugins`, and
  the host is notified. Editing the vendored `@tiktools/plugin-ui` kit
  rebuilds every webview UI. Rebuilds run the UI-only slice of staging:
  cargo never rebuilds on this path.
- `scripts/dev/start-dev.ts` starts the watcher after staging when a
  plugins checkout is present; `TIKTOOLS_DEV_UI_WATCH=0` opts out.
- `PluginPage.vue` treats `plugin.ui-changed` exactly like
  `plugin.started`: coalesced frame reload.

## Non-goals

- HMR-style incremental updates inside the frame: the sandboxed iframe
  cannot hold a vite HMR websocket under the plugin CSP
  (`connect-src 'none'`), and the broker is the only channel. Full
  document reload is the correct granularity for plugin UIs.
