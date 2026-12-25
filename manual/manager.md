# Shared Manager preview

TikTools reuses the Manager from [RemakeBackend #27](https://github.com/RemakeLive/RemakeBackend/pull/27). The checked-in archive was built with Node 24.22.1 and npm 11.9.0 from [eeb5e4f08f66e629d1e783e48a5d1fbb4300cc82](https://github.com/RemakeLive/RemakeBackend/tree/eeb5e4f08f66e629d1e783e48a5d1fbb4300cc82/manager). The package and app both use `@remakelive/ui` 0.5.0-dev.5.

```text
vendor/remakelive-manager/remakelive-manager-0.2.0.tgz
SHA-256 f4d913a3ba31b57ac7887979cb4eed644ee9ce1b32fb941dd0345fdf3491f787
```

The TikTools host exposes read-only summary lists. It validates automation rule templates from the host snapshot, reads the existing condition presets, checks published profile documents against the portable profile schema, and projects published plugin releases through the catalog schema. The preview shows the first public page of profiles and plugin releases. Each response contains display metadata and uses the shared Manager schema. Catalog entries open a detail view. The native host keeps ownership of the session and the review for applying templates or profiles. The Backend Manager’s document editor is available in the package’s standalone mode.

## Run the shared package with the local demo

Run `bun ci`, then start the pinned asset server in embedded mode:

```sh
bun node_modules/@remakelive/manager/server/serve.ts --embed http://localhost:4174
```

Set `TIKTOOLS_MANAGER_LOOPBACK_PORT` to the port the command printed and start the demo in a second terminal:

```sh
TIKTOOLS_MANAGER_LOOPBACK_PORT=45439 bun x --no-install vite --config src/web/demo/vite.config.ts
```

Use the printed port in your command. Visit `http://localhost:4174/TikTools-app/demo/?scenario=automation&locale=en` and open **Manager**. Both servers bind to IPv4 loopback. Open the workspace through `localhost` and the package through `127.0.0.1` so browser cookies are scoped to different hosts. The demo supplies fictional profile and catalog data through its own in-memory host. The package server uses embedded mode and serves the same unmodified Vue bundle used by the Backend Manager.

The preview checks the configured HTTP origin, the exact iframe window and a single-use UUIDv4 on each read, scoped to the current modal opening. The separate sandbox fixture uses an opaque origin and a host-generated nonce, including the dismiss message for Escape pressed inside the iframe.

## Verify

With the two preview servers running:

```sh
bun x --no-install playwright test -c playwright.manager-package.config.ts
bun x --no-install playwright test -c playwright.manager.config.ts
```

Set `TIKTOOLS_TEST_CHROMIUM` to an installed Chromium executable if needed.

The pinned package expects two distinct HTTP origins. Packaged desktop and single-origin static demo builds need compatible offline embedding support from the shared package. The draft leaves those entry points disabled. The local preview closes through the modal controls and restores focus to the launcher. Escape from inside the shared bundle needs a frame-dismiss message from that bundle. Native WebView behavior still needs acceptance on each supported platform.
