# Offline LIVE provider

This sample starts a session, emits a chat message, follow, like and room
statistics, and ends the session. Each run uses the same demonstration events.
It runs without credentials or a network connection and depends only on the
public provider SDK.

Build and link it using an isolated development directory. These commands are
for Linux and macOS. On Windows, copy the executable with its `.exe` extension.

```bash
demo_provider=$(mktemp -d)
cargo build --locked -p tiktools-provider-mock --target-dir "$demo_provider/build"
cp providers/mock/provider.json "$demo_provider/"
cp "$demo_provider/build/debug/tiktools-provider-mock" "$demo_provider/"
tiktools provider link "$demo_provider"
tiktools provider info org.remakelive.mock
```

With RemakeLive Studio running, send a subscription request using the same CLI profile.
The session and events appear through the host's regular LIVE ingestion route.

```bash
tiktools provider connect org.remakelive.mock demo demo-channel
tiktools provider sessions
tiktools provider unlink org.remakelive.mock
```

The process tests exercise the actual executable through framed standard I/O.
They verify its identity and protocol, event order, failure responses, and clean
exit.

```bash
cargo test --locked -p tiktools-provider-mock
```
