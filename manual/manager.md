# Shared Manager preview

TikTools reuses the Manager from [RemakeBackend #27](https://github.com/RemakeLive/RemakeBackend/pull/27). The checked-in archive was built with Node 24.22.1 and npm 11.9.0 from [07ff8fd471466a9fd4a11978cfb31b666e1ad71f](https://github.com/RemakeLive/RemakeBackend/tree/07ff8fd471466a9fd4a11978cfb31b666e1ad71f/manager). The package and app both use `@remakelive/ui` 0.5.0-dev.5.

```text
vendor/remakelive-manager/remakelive-manager-0.2.1.tgz
SHA-256 1a4b507a27a0bbcae6e4cb49f67e8f263781dccb270bf3c56f3e946e63d22596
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

The preview checks the configured HTTP origin, the exact iframe window and a single-use UUIDv4 on each read, scoped to the current modal opening. The separate sandbox fixture uses an opaque origin and a host-generated nonce, including the shared dismiss message for Escape pressed inside the iframe.

## Verify

With the two preview servers running:

```sh
bun x --no-install playwright test -c playwright.manager-package.config.ts
bun x --no-install playwright test -c playwright.manager.config.ts
```

Set `TIKTOOLS_TEST_CHROMIUM` to an installed Chromium executable if needed.

The local preview closes through the modal controls or the shared frame’s scoped Escape dismissal and restores focus to the launcher. Escape in a Manager detail dialog closes that detail first.

### Packaged Linux gate

A Linux desktop build ran its packaged asset resolver and CSP under WebKitGTK 2.54.0 and Xvfb with a disposable profile.

| Probe | Result |
| --- | --- |
| Packaged parent | Serialized as `tiktools://app`. It was a secure context with `crypto.randomUUID`. |
| Pinned Manager HTTP document | The packaged `frame-src` blocked navigation before the Manager document loaded. |
| Existing sandboxed plugin frame, used as a control | Serialized messages as `null` even though its document URL uses `tiktools-plugin://app`. It was a secure context. |
| Control frame authority | The frame had no readable cookies and could access neither storage nor the synthetic parent marker. The owner sender and Wry's IPC proxy were absent. WebKitGTK's raw message handler was present, so the owner capability check remains required. |

The shared Manager contract accepts exact HTTP(S) origins. The packaged parent’s custom origin fails that check independently of CSP. Packaged desktop and single-origin static demo builds keep Manager disabled. The native Manager modal could not open in this probe. Windows Manager acceptance remains deferred.
