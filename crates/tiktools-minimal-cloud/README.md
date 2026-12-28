# Experimental minimal cloud SDK and CLI

This native Rust experiment talks to [RemakeBackend candidate a8f5246](https://github.com/RemakeLive/RemakeBackend/tree/a8f5246b2e1933a17dc98c4d266598c6e2a27114/minimal) from [backend PR #28](https://github.com/RemakeLive/RemakeBackend/pull/28). The desktop app still uses its production cloud client and consent, outbox and recovery flows. No browser bridge, background sync, provider discovery or account migration is enabled.

## Run the real client and server

Use a Linux development machine with Rust 1.101 and Python 3.11+. From the app root, point the runner at a separate, clean checkout. The following commands create one in a new sibling directory.

```sh
git clone https://github.com/RemakeLive/RemakeBackend.git ../minimal-server
git -C ../minimal-server fetch origin pull/28/head
git -C ../minimal-server switch --detach a8f5246b2e1933a17dc98c4d266598c6e2a27114
crates/tiktools-minimal-cloud/tests/local.sh ../minimal-server
```

The runner builds the private and hosted servers, preferences example and CLI, checks the generated schemas and OpenAPI document, and runs the SDK tests including the opt-in process tests. It creates fresh SQLite stores, synthetic accounts, recovery keys and a signed catalog fixture. Only loopback is used at runtime. Building can require access to the workspace's Git and Cargo dependencies.

For ordinary offline development with cached dependencies, run `cargo test --locked --offline -p tiktools-minimal-cloud`. This compares the Rust types to [the generated server schemas](schemas.json) and exercises input boundaries. It skips the process tests. To change the pin, review the upstream route and schema diff, update the types and copy the generated `minimal/schemas.json` unchanged. Update the checkout and runner revisions together and rerun the process tests.

## Choose a backend

The SDK reuses [RemakeLive Studio’ official origin and normalizer](../tiktools-cloud-auth/src/origin.rs). The app keeps its existing build and debug overrides. The experimental client reads no environment overrides, keychain, cookies or saved session. Do not point experiments at production.

Initialize the process TLS provider once as in [the native example](examples/preferences.rs). Choose one target explicitly.

| Target | Native constructor | Access |
| --- | --- | --- |
| Organization | `Backend::default()` | Official `DEFAULT_CLOUD_ORIGIN` with Better Auth. Reserved for a future service rollout. |
| Custom hosted | `Backend::authenticated(origin)?` | Better Auth on an explicitly trusted server. |
| Private single owner | `Backend::single_owner(origin)?` | No login. Only literal 127.0.0.1 or [::1] on a trusted single-user machine. |
| Private automation | `Client::local(port, token)?` | A disposable 64-hex bearer for the separate IPv4 loopback test profile. |

Use `Client::connect(backend, Some(credentials)).await?` for login and `None` only for single owner. The credentials carry the origin they were issued for. Select a new client and new credentials when switching servers. Each client has an immutable origin and session. The SDK has no shared cache or outbox. Keep pending work and local copies scoped to the canonical origin and owner, and never replay them on a newly selected backend. Remote connections require HTTPS. No redirects, proxies, automatic retries or fallback to anonymous access. The request timeout is five seconds.

Hosted login uses the server’s Better Auth implementation through POST /v1/session. The existing desktop browser handoff requires different native routes. The SDK keeps its opaque bearer in memory, returns only owner and expiry from `session()`, and consumes the handle on `logout()`. A 401 requires a fresh login. Back off on 429.

## Automate a disposable fixture

After running the integration suite above, start a fresh single-owner server from the app root in a separate terminal. Keep the temporary directory private. Stop the server with Ctrl+C when finished and discard the fixture.

```sh
umask 077
fixture=$(mktemp -d)
bin=../minimal-server/minimal/target/debug/minimal-cloud
"$bin" config local > "$fixture/config.json"
"$bin" init "$fixture/store" local < "$fixture/config.json"
"$bin" serve "$fixture/store" < "$fixture/config.json"
```

In the app root in another terminal, replace 32001 with the printed port. A new store returns `[]`.

```sh
printf '%s\n' '{"backend":{"mode":"local","origin":"http://127.0.0.1:32001"},"operation":{"op":"list"}}' | cargo run --quiet --locked -p tiktools-minimal-cloud --example minimal-cloud-cli
```

Pipe one JSON object through private stdin, up to 1 MiB. No arguments or interactive input are accepted. For authenticated testing, have a trusted process construct the input in memory as in [the process tests](tests/local.rs). Never put passwords or tokens in shell commands, logs or webviews.

- `custom` takes an explicit `origin` and a `credentials` object with its own matching `origin`, `email` and `password`. The `hosted` selector takes only `credentials` and selects the official origin.
- `automation` takes `port` and `token`. The [desktop preferences example](examples/preferences.rs) uses this profile to send only theme and reduced motion.
- Operations are `list`, `get` with `id`, `put` with `id` and `write` containing `expected_revision` and `document`, `delete` with `id` and `expected_revision`, `export`, `import` with `backup`, `restore` with `id`, `restore` and `confirm: true`, `catalog` and hosted `session`.
- The CLI signs out after one hosted operation, including failed operations. Protect JSON stdout as private data. Success exits 0. Empty lists and catalogs return `[]`. Delete and import return `null`. Exit 2 indicates bad input or configuration, 3 an HTTP rejection, and 4 a transport, response or output failure. HTTP 408 and 5xx on a mutation also return 4 because a gateway can lose the response after a commit. Check state before retrying an uncertain write. A confirmed write with lost output is reported on stderr with exit 4. Exit 5 preserves successful JSON output when logout is unconfirmed. Do not repeat a committed write. If the operation itself failed, its exit code takes precedence over logout failure.

## Data operations

| Method | Caller responsibility |
| --- | --- |
| `list`, `get` | Read records for the current owner. IDs begin with a lowercase ASCII letter and allow lowercase letters, digits and hyphens up to 64 bytes. |
| `put` | Supply zero for creation or the observed revision for replacement. Keep the document type. Save the returned revision even for a new ID, since deletion can raise the starting revision. If the reply is lost, call `get` and compare the current document and revision before deciding what to do. A matching payload alone cannot prove which writer committed it. |
| `delete` | Supply the observed positive revision. On a 409, reread before deciding how to proceed. After a transport failure, check the result before repeating a mutation. |
| `export`, `import` | Serialize the entire backup/v2 envelope with serde_json. Keep the readable data private. The destination server verifies the MAC and requires a fresh store for the same owner and recovery key. Keep the key separate on the server. |
| `restore` | Send an intact private checkpoint, the original record revision as `source_revision`, and the observed live revision as `expected_revision`. Confirm after reviewing the target and both revisions. On success use the returned record at the same Cloud and local IDs. |
| `catalog` | Treat references as display metadata. Keep package verification, signature checks, installation and activation in their existing trusted paths. |

The [v1 API](https://github.com/RemakeLive/RemakeBackend/blob/a8f5246b2e1933a17dc98c4d266598c6e2a27114/minimal/openapi.json) accepts preferences, plugin selection, variables, notes, tasks and declarative overlay stages. Plugin selection represents desired state only. Supply only portable, nonsecret variables. Numeric values must be safe integers. The SDK never reads the host variable store. Server rejections expose the HTTP status only. The SDK caps decoded response bodies at 4 MiB and rejects unknown document and backup versions.

## Restore an overlay checkpoint

Keep the mapping between the Cloud record ID, the overlay's `local_id` and its
publication URL in the owner profile. Assign each local ID to a single Cloud
record per publication directory. Use `export` to write a complete signed
checkpoint under a private directory. Use a new filename for each checkpoint.
The server caps each compact signed checkpoint at 256 KiB and accepts recovery
request bodies up to 1 MiB. A capacity error (HTTP 413) leaves data intact.
List, inspect and delete retained files from that private directory. The server
holds live documents and exports checkpoints on demand.

For example, with the explicitly selected single-owner loopback backend,
export a checkpoint and inspect the selected record.

```bash
umask 077
checkpoints=$(mktemp -d)
client=target/debug/examples/minimal-cloud-cli
jq -nc --arg origin "$origin" \
  '{backend:{mode:"local",$origin},operation:{op:"export"}}' |
  "$client" > "$checkpoints/before.json"
jq --arg id "$id" '.snapshot.records[] | select(.id == $id)' "$checkpoints/before.json"
```

Read the live record with `get`. After reviewing its revision and the
checkpoint's selected record revision, run the following explicit restore.
Use the existing local ID and original URL when rebuilding output. Successful
restore advances the live revision. A stale revision returns 409. A deleted
Cloud record requires fresh-destination account recovery. Missing or stale
local output can be regenerated from a successful `get` without a Cloud write.

```bash
jq -nc --arg origin "$origin" --arg id "$id" \
  --argjson source_revision "$source_revision" --argjson expected_revision "$live_revision" \
  --slurpfile backup "$checkpoints/before.json" \
  '{backend:{mode:"local",$origin},operation:{op:"restore",$id,confirm:true,
    restore:{$source_revision,$expected_revision,backup:$backup[0]}}}' | "$client"
```

The optional [Stage Engine publisher](examples/publish-stage-overlay.mjs)
takes a record from the CLI on stdin. Pass the trusted Stage Engine CLI
absolute path, an existing publication directory, the Cloud ID and the
existing local ID. It rebuilds `LOCAL_ID.html` at the same path. This example
supports one scene with reviewed `headline` layers. It rejects asset
references, since this example has no trusted local asset resolver. Private
checkpoint files belong outside the published directory. Serialize publications
for each local ID. After an interrupted build or an uncertain write, read the
current Cloud record and publish from that fresh read. Pipe the result of
`get` into the publisher to rebuild the original file after restore.

```bash
jq -nc --arg origin "$origin" --arg id "$id" \
  '{backend:{mode:"local",$origin},operation:{op:"get",$id}}' |
  "$client" |
  node crates/tiktools-minimal-cloud/examples/publish-stage-overlay.mjs \
    "$stage_cli" "$published" "$id" "$local_id"
```

### Reproduce the browser acceptance test

Build Stage Engine at commit
[`7abe6188`](https://github.com/RemakeLive/stage-engine/tree/7abe6188a722ac8b12c7ef1ed3c670b1dbe628b6)
with `npm ci && npm run build`. From the RemakeLive Studio root run `bun ci`,
install Chromium with `bun x playwright install chromium`, and build the
native example (`cargo build --locked -p tiktools-minimal-cloud --example
minimal-cloud-cli`). Use the SQLite backend built by `tests/local.sh` above.

```bash
node crates/tiktools-minimal-cloud/tests/stage-recovery.mjs \
  ../minimal-server/minimal/target/debug/minimal-cloud \
  target/debug/examples/minimal-cloud-cli \
  ../stage-engine/dist/cli.js
```

The test creates a disposable profile and two loopback listeners. Chromium
renders a self-contained Stage Engine export before and after a confirmed
Cloud restore. The example operates independently of the desktop package
lifecycle. The native editor, snapshot adapter and asset integration are
tracked in [RemakeLive Studio #541](https://github.com/RemakeLive/remakelive-studio/issues/541).

### Republish an existing widget URL

The optional widget publisher uses the existing standalone widget server and
atomic publication helper from
[Plugins #34](https://github.com/RemakeLive/remakelive-studio-plugins/pull/34).
It preserves the local widget ID and its ranking or competition binding. The
selected Cloud stage supplies reviewed headlines, and the publisher installs
the example presentation in place of the old compiled presentation. Back up
the existing widget first. The original compiled presentation and its editable
source association can be recovered from that local widget revision. If the
manifest is missing, recover it from the local revision before using this
command. Keep the widget server's original
loopback port.

```bash
jq -nc --arg origin "$origin" --arg id "$id" \
  '{backend:{mode:"local",$origin},operation:{op:"get",$id}}' |
  "$client" |
  bun crates/tiktools-minimal-cloud/examples/publish-widget-overlay.mjs \
    "$plugins_checkout" "$widget_owner_dir" "$id" "$local_id" --confirm
```

Use a trusted absolute checkout of `RemakeLive/remakelive-studio-plugins` at
`5b9ac870fae7eaaf462e8a209d10dd5c1175c23f` or a reviewed compatible revision.
Build that checkout with `bun ci && bun run widgets`. To run the same browser
acceptance test against the original widget route, pass the checkout path as
the fourth argument to `stage-recovery.mjs`. The default widget is a reveal.
Pass `ranking` as the fifth argument to verify a ranking widget.

The widget test supplies scoped ranking or competition fixtures using the existing
WebView event contract. A desktop host still needs to provide those snapshots
to an installed editor or renderer. Native clipboard and editor packaging
remain part of the desktop integration tracked in [RemakeLive Studio #541](https://github.com/RemakeLive/remakelive-studio/issues/541).
