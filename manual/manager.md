# Shared Manager preview

RemakeLive Studio reuses the Manager from [RemakeBackend #27](https://github.com/RemakeLive/RemakeBackend/pull/27). The GitHub release archive was built with Node 24.22.1 and npm 11.9.0 from [1083ca2ada3f112657811848640265fbbb02d31e](https://github.com/RemakeLive/RemakeBackend/tree/1083ca2ada3f112657811848640265fbbb02d31e/manager). The packaged Manager pins `@remakelive/ui` 0.5.0-dev.5 independently of the app.

```text
https://github.com/RemakeLive/RemakeBackend/releases/download/manager-v0.2.3/remakelive-manager-0.2.3.tgz
SHA-256 86b1039cc7e64612961b47c4083c3c4f41e1b417371ba293b7373400043536f9
```

The RemakeLive Studio host exposes read-only summary lists. It validates automation rule templates from the host snapshot, reads the existing condition presets, checks published profile documents against the portable profile schema, and projects published plugin releases through the catalog schema. The preview reads the first public page of profiles and plugin releases. It returns validated profile summaries that finish within six seconds and cancels pending frontend reads when the modal closes. Each response contains display metadata and uses the shared Manager schema. Catalog entries open a detail view. The native host keeps ownership of the session and the review for applying templates or profiles. The Backend Manager’s document editor is available in the package’s standalone mode.

## Automated backend checks

Run from the app root with the pinned Bun version, Node, Rust/Cargo, Chromium and a trusted [RemakeBackend checkout](https://github.com/RemakeLive/RemakeBackend). Initial tool and dependency downloads require network access.

```sh
bun ci
bun x --no-install playwright install chromium
REMAKE_BACKEND_DIR=/path/to/RemakeBackend bun run e2e:backend
```

With a trusted checkout at `../RemakeBackend` or `~/Documentos/GitHub/RemakeBackend`, just run `bun run e2e:backend`. An explicit directory takes precedence and a missing checkout fails the run. Set `TIKTOOLS_TEST_CHROMIUM` to use an existing browser. Stop any manual preview using port 4174 first. The other ports are selected automatically on IPv4 loopback.

Use RemakeBackend [e6f2c39](https://github.com/RemakeLive/RemakeBackend/commit/e6f2c39b363773d9e439cb1a89cc52ede3750b4c) or a compatible checkout with the 1.2 overlay contract. The runner builds `minimal-cloud` with its lockfile and starts two modes of the app's pinned Manager package.

- The embedded demo checks the sandbox, catalog, focus and responsive layout with fictional host data.
- Standalone Manager loads a signed fixture catalog and edits a private task on the real local service. The test reviews and saves an edit, handles a concurrent writer, and restores the backup to a separate store. A different owner cannot read the task or import the backup. A second restore cannot overwrite existing data.

The runner generates disposable identities in memory, pipes configuration to child processes, stops the servers and removes the temporary stores. It keeps the Rust build cache. No production login, plugin execution, screenshots, video or traces are required. A third scenario restores an `overlay/v1` checkpoint at its existing local ID and rejects attempts with a foreign account or stale revision. This API test does not render the native browser source. Another scenario uses a synthetic loopback relay to verify the demo’s HTTP and WebSocket connection lifecycle.

To run the same command in GitHub Actions, dispatch **Backend browser tests**. The workflow checks out a fixed backend commit and uses the Manager archive from the app lockfile. To target one scenario locally, append `--grep Manager` or a more specific Playwright title filter.

## Run the shared package with the local demo

Run `bun ci`, then start the pinned asset server in embedded mode:

```sh
bun node_modules/@remakelive/manager/server/serve.ts --embed http://localhost:4174
```

Set `TIKTOOLS_MANAGER_LOOPBACK_PORT` to the port the command printed and start the demo in a second terminal:

```sh
TIKTOOLS_MANAGER_LOOPBACK_PORT=45439 bun x --no-install vite --config src/web/demo/vite.config.ts
```

Use the printed port in your command. Visit `http://localhost:4174/remakelive-studio/demo/?scenario=automation&locale=en` and open **Manager**. Both servers bind to IPv4 loopback. Open the workspace through `localhost` and the package through `127.0.0.1` so browser cookies are scoped to different hosts. The demo supplies fictional profile and catalog data through its own in-memory host. The package server uses embedded mode and serves the same unmodified Vue bundle used by the Backend Manager.

The preview checks the configured HTTP origin, the exact iframe window and a single-use UUIDv4 on each read, scoped to the current modal opening. The separate sandbox fixture uses an opaque origin and a host-generated nonce, including the shared dismiss message for Escape pressed inside the iframe.

## Verify

With the two preview servers running:

```sh
bun x --no-install playwright test -c playwright.manager-package.config.ts
bun x --no-install playwright test -c playwright.manager.config.ts
```

Set `TIKTOOLS_TEST_CHROMIUM` to an installed Chromium executable if needed.

The local preview closes through the modal controls or the shared frame’s scoped Escape dismissal and restores focus to the launcher. Escape in a Manager detail dialog closes that detail first.

### Packaged Linux

The Linux desktop serves the pinned bundle from `tiktools-manager://app/index.html` and its own JavaScript and CSS assets. The packaged parent CSP permits only that Manager entry document. The Manager response permits only `tiktools://app` to frame it and disables network connections. The ordinary packaged asset responder and local browser adapter keep the Manager files behind the dedicated route.

The packaged Linux build ran in WebKitGTK 2.54.0 under Xvfb with a disposable profile. The parent serialized as `tiktools://app` and the frame as `tiktools-manager://app`. Both were secure contexts with `crypto.randomUUID`. The Manager rendered an action template through the versioned catalog bridge. The frame could read neither the synthetic parent state nor cookies. It received neither the guarded owner sender nor Wry's IPC proxy. WebKitGTK still exposed its raw message handler, which did not authorize an unframed health request.

A trusted Escape inside the Manager dismissed the native shell dialog and restored focus to its launcher. Reopening created a fresh frame, and dismissal removed it. The static demo still needs a dedicated Manager origin. Windows Manager acceptance remains deferred.
