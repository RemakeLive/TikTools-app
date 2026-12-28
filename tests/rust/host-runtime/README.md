# Host transport pilot

On Linux, install the Rust toolchain, GTK 3 and WebKitGTK 4.1 development
packages, Xvfb and xauth. From the app root, supply a local Git checkout of
[host-runtime](https://github.com/RemakeLive/host-runtime) containing the
revision pinned by the app. A Cargo Git checkout also works.

```sh
GDK_BACKEND=x11 xvfb-run -a tests/rust/host-runtime/run.sh /path/to/host-runtime
```

The runner extracts the pinned commit to a temporary directory and builds a
small dispatcher there. It checks full JSON responses for a Unicode request ID,
malformed JSON, an unknown method, invalid parameters and successful recovery
on the same connection. The transports are subprocess stdio, a Unix socket
pair, WebSocket frames over an in-memory stream and a GTK WebView with a
JavaScript IPC round trip. This isolates framing and dispatch from app
authorization, network negotiation and desktop packaging.

## Linux sample at 83b766b4d03272ce8bc73a838971760e4cdbb64f

| Features | Unique normal dependency graph entries including root | Clean build |
| --- | ---: | ---: |
| stdio, ipc, websocket | 50 | 16.457 s |
| Same plus webview | 120 | 70.740 s |

One wall-clock sample per variant, headless first, with separate empty target
directories, two jobs, cached sources, dev profile, debug symbols and
incremental compilation disabled, and no compiler wrapper. The runner strips
Cargo's repeated-node markers before counting unique package descriptions.
Build times are observations on one machine. The headless graph check fails
if GTK, Wry, WebKitGTK, the desktop adapter or RemakeLive Studio core appears.
