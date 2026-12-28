# LIVE providers

The desktop and headless CLI can ship with any subset of the locked providers. The `defaultBundle` list in `providers.lock` selects TikTok and Twitch for default builds. Additional signed catalog entries stay available through Connections without being installed automatically. Leave an opt-in provider out of this list. Each stream or discovery query runs in its own executable. RemakeLive Studio can start without that executable, and adding or replacing a provider does not require relinking the host. The **Connections** page switches between installed platforms. Choose **+** to add another platform. The existing TikTok controls continue to use the selected TikTok package.

## Select a build

| Goal | Command from the RemakeLive Studio checkout |
| --- | --- |
| Build only the host | `cargo build --locked -p tiktools-cli` |
| Stage the default providers next to a debug host | `bun scripts/release/stage-bundled-providers.ts` |
| Run with Twitch alone | `TIKTOOLS_BUNDLED_PROVIDERS=org.remakelive.twitch bun run start` |
| Stage TikTok alone | `TIKTOOLS_BUNDLED_PROVIDERS=org.remakelive.tiktok bun scripts/release/stage-bundled-providers.ts` |
| Stage a build with no bundled providers | `TIKTOOLS_NO_BUNDLED_PROVIDERS=1 bun scripts/release/stage-bundled-providers.ts` |
| Use a separate checkout for bundling | `TIKTOOLS_TIKTOK_PROVIDER_SOURCE=../my-provider bun scripts/release/stage-bundled-providers.ts` |
| Try the protocol offline | Follow the [mock provider walkthrough](mock/README.md) |

Staging replaces the entire generated `providers` directory in the selected profile. Run it with `--release` for release builds. An explicit `CARGO_BUILD_TARGET` puts the profile directory under the target triple. A provider-free bundle still honors installed and linked packages in the user profile. Set `TIKTOOLS_HOME` to a new temporary directory for an isolated profile.

Set `TIKTOOLS_BUNDLED_PROVIDERS` to comma-separated IDs for release packaging or development. Unknown IDs and duplicate selections fail before compilation. Installed providers remain available independently of the build selection.

The [Twitch provider](https://github.com/RemakeLive/remakelive-studio-provider-twitch) uses guest IRC over WebSockets. In Connections, select Twitch and choose a channel from the TwitchTracker directory. Search filters the current snapshot of public channels. You can also enter a name directly, even when the directory is unavailable. Press **Connect** to start chat. On disconnect, Twitch finishes accepted messages and confirms the session end.

The old app-local plugin reference is retired and installed legacy plugin data is preserved. TikTok, Twitch, the host and the offline example share a [LIVE SDK](https://github.com/RemakeLive/remakelive-studio-provider-sdk) revision. Pin the SDK in each provider and update the app workspace dependencies together when changing the protocol.

## Signed binary distribution

Development and release packaging download the same signed GitHub release assets used by **Connections → + → Add**. The desktop lists official releases from its embedded lock without contacting GitHub. Installation downloads only the selected platform and never replaces an existing package. The signature covers the exact manifest bytes, including the binary SHA-256, target and protocol. The app also checks the manifest digest against the lock. The catalog does not accept a URL or key from a webview.

Linux and Windows x86-64 builds are published by the provider repositories. The packaging cache lives under `target/provider-releases/<manifest-sha256>` and is verified before each use. If a cache entry is corrupt, remove that digest directory and repeat the command. For local work on other targets or modifications to provider code, use `TIKTOOLS_BUILD_PROVIDERS_FROM_SOURCE=1`. Source builds are explicit and do not inherit a release signature.

### Update a pin

1. Run the provider tests on the default branch. Publish a matching version tag such as `v1.0.4` in the provider repository. Its SDK workflow builds each target and signs manifests in a separate job using the repository's `PROVIDER_ED25519_PKCS8` secret.
2. Review the source revision, manifest, version and protocol. Update the source wrapper and its Cargo.lock, and copy the reviewed provider.json. Keep the provider public key pinned independently of the release assets. Key rotation requires a separately reviewed change of trust.
3. Update the version in providers.lock and clear only that provider's artifacts map. Run `bun scripts/release/refresh-provider-releases.ts org.remakelive.tiktok` or use the Twitch ID. The command verifies both binaries before recording manifest digests.
4. Test `bun scripts/release/stage-bundled-providers.ts` and the desktop installer with `cargo test -p tiktools-desktop installed_releases_resolve -- --ignored`. Commit the updated lock and wrapper together.

## Export the pinned standalone TikTok provider

The [packaging workspace](tiktok/Cargo.toml) pins the [standalone provider](https://github.com/RemakeLive/remakelive-studio-provider-tiktok) by commit. The provider owns its Signer dependencies. The export requires Git and network access. The source export pins the external SDK. Start with an empty output directory.

```sh
bun scripts/release/export-tiktok-provider.ts ../my-provider
cargo test --locked --manifest-path ../my-provider/Cargo.toml
```

Make signer changes upstream and pin the reviewed revision in the standalone provider.
Review API and fixture changes before distributing a new version. To test a local build, run

```sh
bun scripts/release/export-tiktok-provider.ts ../local-provider
cargo build --locked --manifest-path ../local-provider/Cargo.toml --bin tiktools-provider-tiktok
cp ../local-provider/provider.json ../local-provider/target/debug/
target/debug/tiktools provider link ../local-provider/target/debug
target/debug/tiktools provider info org.remakelive.tiktok
target/debug/tiktools provider unlink org.remakelive.tiktok
```

On Windows the executable has an additional `.exe` suffix. A link trusts the executable in place, including subsequent rebuilds. Changes apply to the next connection or query. Existing sessions retain their original process. For distribution use [signed packages, updates and rollback](../crates/tiktools-provider-registry/README.md). The offline CLI manages executable trust and installation. Those operations are outside the web control API.

The release lock in [providers.lock](../providers.lock) records the available packages. When updating the bundled signer, review the [automation descriptor snapshot](tiktok/contract-export/README.md), fixtures and the provider lockfile together. Run `bun scripts/ci/check-tiktok-signer-revision.ts` to check the boundary. A separately installed package can support more events than the host's compatibility projections.

## Implement another provider

- [API](https://github.com/RemakeLive/remakelive-studio-provider-sdk/blob/main/tiktools-provider-api/src/frame.rs) defines protocol v1. Standard input and output carry UTF-8 JSON frames with a big-endian unsigned 32-bit length, limited to 4 MiB and 127 nested JSON containers including the envelope. Reserve standard output for the protocol.
- [SDK](https://github.com/RemakeLive/remakelive-studio-provider-sdk/blob/main/tiktools-provider-sdk/src/lib.rs) sends the manifest ID and protocol in `Hello`, reads one request and writes responses. Declare `live.ingest` plus the event capabilities you implement. Use [the mock manifest](mock/provider.json) and [example program](mock/src/main.rs) as a starting point.
- For `Subscribe`, send a `SessionStart` with the requested stream and channel ID, then events or gap/state notifications, followed by one `SessionEnd`. A batch carries 1–96 messages. Use `Session::subscribe_cooperative` and listen for `Session::closed()` to stop your reader, drain queued events and report outstanding losses before sending `SessionEnd`. The default `Session::subscribe` cancels the handler immediately on host EOF. The [testkit](https://github.com/RemakeLive/remakelive-studio-provider-sdk/blob/ab00a48c420ff8dd180ccb7439a48d9add266afa/tiktools-provider-testkit/src/lib.rs) runs an executable without a desktop.
- The [host](../crates/tiktools-provider-host/src/lib.rs) checks identity before sending a request, owns process lifetimes, and terminates unresponsive children. The [core](../crates/tiktools-core/src/live_platforms/sidecar.rs) assigns the platform identity, validates transitions and capabilities, and owns feed, points and automation effects. The limit is 32 streams per provider and 128 across providers.
- With a running host use `tiktools provider connect <id> <stream> <channel>`, `tiktools provider sessions` and `tiktools provider disconnect <id> <stream>`. The equivalent local control methods are `live.provider.list`, `live.provider.sessions`, `live.provider.connect` and `live.provider.disconnect`.

The TikTok compatibility adapter retains guest and session authentication, discovery, Pick LIVE and the existing single active creator. Connect and Pick send one initial `Connected` response after successful startup. Startup allows up to six minutes for retry delays and network attempts. A `Gap` frame reports lost broadcasts on a continuing connection. Session snapshots mark terminal errors with `ended: true`. Its richer connection frames preserve the current automation metadata. Unknown normalized topics travel as opaque data. Generic subscriptions do not receive TikTok credentials. OAuth requires a provider-specific authorization flow and is not enabled here.

## Trust and storage

Providers are native programs running with the user's OS permissions. Process separation contains crashes but provides no OS sandbox. Only link trusted local builds or install packages from a trusted publisher. The host clears unrelated environment variables and passes the selected session through the request pipe after checking the provider identity, protocol and declared authentication method. Keep credentials out of manifests, logs and command-line arguments.

The registry lives under `$TIKTOOLS_HOME/data/providers` or `$TIKTOOLS_DATA_DIR/providers` when overridden. The host sets `TIKTOOLS_PROVIDER_DATA` to a per-provider runtime directory. A mirror configured through `TIKTOOLS_TIKTOK_BUNDLE_URL` must serve the exact bundle pinned by the embedded Signer. `TIKTOOLS_TIKTOK_BUNDLE_SHA256` can add a check. Rotation requires a provider rebuild. The TikTok provider shares rate-limit deadlines across its processes without saving cookies there.

## Manage desktop platforms

In **Connections**, select a platform to see its channel controls. Switching platforms leaves current sessions running. Choose **+** to refresh the catalog or add another platform.

The switch in the connection header controls whether a platform accepts new connections. **+** opens the catalog. Choose **Add** to install a verified package or enable an inactive platform. The dialog does not ask for keys, paths or IDs.

### Publish a local catalog entry

Provision the publisher’s 32-byte Ed25519 key separately in `providers/trusted-keys/<publisher>.pub` under the profile data directory. Place the signed package under `providers/catalog/<provider-id>/` with `provider.json`, `provider.sig`, the executable for this platform and a `publisher.txt` containing the publisher name. The desktop validates the manifest against the provisioned key before listing it and checks the selected release and binary digest on installation. The package cannot supply its own trust anchor. Local catalog entries cannot replace official IDs in `providers.lock`. Use the CLI for updates and rollback.

### Optional chat artwork

A LIVE v1 provider can send individual emote occurrences in the existing
`event.extensions.chatEmotes` array. This app-side convention requires no
change to the original comment or SDK serialization. For example, the second
word in `🙂 Kappa Kappa` starts at UTF-16 offset 9.

```json
{
  "payload": { "kind": "chat", "comment": "🙂 Kappa Kappa" },
  "extensions": {
    "chatEmotes": [
      { "id": "25", "index": 9, "shortcode": "Kappa", "imageUrl": "https://example.org/k.png" }
    ]
  }
}
```

Send occurrences in ascending order with a zero-based UTF-16 index and the
exact token, including brackets if present. The host checks the first 64
entries. It skips overlaps, mismatches, empty or oversized identifiers and
tokens (128 bytes each), and invalid artwork URLs (HTTPS, no credentials,
up to 2048 bytes). Accepted entries reach automation in `data.emotes`.
The feed keeps the original text when images are disabled or fail to load.
Providers that omit the extension can continue sending plain chat.

### Browse before connecting

From a running local host, use `tiktools --json provider channels <id> [keyword]`
or call `live.provider.channels` with `{"providerId":"org.remakelive.twitch","keyword":""}`.
An enabled provider must declare guest authentication and `live.discovery`.
This read-only method takes no credentials and returns at most 50 rooms. The
provider may filter just its current public page. Entries can go offline.
Pass the chosen `uniqueId` to `provider connect`. Never use a directory room ID
to attribute chat or to establish the connected room. TikTok keeps its own
`live.channels` method and session handling.

In Connections, choose Explore to request a page. Selecting a row fills the
channel field. Only Connect starts chat. Older installed providers without
discovery retain manual entry. A local provider link overrides a bundled
release until unlinked, so only link a trusted build in a private directory.
