# Local minimal cloud SDK

This native Rust experiment talks to [RemakeBackend at 53169f4](https://github.com/RemakeLive/RemakeBackend/tree/53169f4df50bd739cdf0df23cff31e330c1cf7f0/minimal) ([backend PR #25](https://github.com/RemakeLive/RemakeBackend/pull/25)). The desktop app still uses its production cloud client and consent, outbox and recovery flows. No browser bridge, background sync, provider discovery or account migration is enabled.

## Run the real client and server

Use a Linux development machine with Rust 1.101 and Python 3.11+. From the app root, point the runner at a separate, clean checkout. The following commands create one in a new sibling directory.

```sh
git clone --branch experiment/minimal-rust-backend --single-branch https://github.com/RemakeLive/RemakeBackend.git ../minimal-server
git -C ../minimal-server switch --detach 53169f4df50bd739cdf0df23cff31e330c1cf7f0
crates/tiktools-minimal-cloud/tests/local.sh ../minimal-server
```

The runner builds both binaries, checks the generated schemas and OpenAPI document, and runs the SDK tests including the opt-in process test. It creates fresh SQLite stores, synthetic accounts, recovery keys and a signed catalog fixture. Only loopback is used at runtime. Building can require access to the workspace's Git and Cargo dependencies.

For ordinary offline development with cached dependencies, run `cargo test --locked --offline -p tiktools-minimal-cloud`. This compares the Rust types to [the generated server schemas](schemas.json) and exercises input boundaries. It skips the process test. To change the pin, review the upstream route and schema diff, update the types and copy the generated `minimal/schemas.json` unchanged. Update the checkout and runner revisions together and rerun the process test.

## Native use

Initialize the application's TLS provider once at startup as in [the preferences example](examples/preferences.rs). Pass the nonzero port printed by the trusted local server and the disposable account token to `Client::local`. The client fixes the host to IPv4 loopback, disables proxies, redirects and retries, and sets a five-second request timeout. It uses plain HTTP on a trusted machine. Never use production credentials.

The example accepts one JSON object on private stdin through EOF. Supply `port`, `token`, `expected_revision` and a `preferences` object with `theme` and `reducedMotion`. The example writes only those two settings to the desktop document and prints the resulting revision. The [process test](tests/local.rs) demonstrates this without storing a token or putting it on a command line. Keep credentials and private documents out of logs and webviews.

| Method | Caller responsibility |
| --- | --- |
| `list`, `get` | Read records for the authenticated owner. IDs begin with a lowercase ASCII letter and allow lowercase letters, digits and hyphens up to 64 bytes. |
| `put` | Supply zero for creation or the observed revision for replacement. Keep the document type. Save the returned revision even for a new ID, since deletion can raise the starting revision. |
| `delete` | Supply the observed positive revision. On a 409, reread before deciding how to proceed. After a transport failure, check the result before repeating a mutation. |
| `export`, `import` | Serialize the entire backup/v2 envelope with serde_json. Keep the readable data private. The destination server verifies the MAC and requires a fresh store for the same owner and recovery key. Keep the key separate on the server. |
| `catalog` | Treat references as display metadata. Keep package verification, signature checks, installation and activation in their existing trusted paths. |

The [v1 API](https://github.com/RemakeLive/RemakeBackend/blob/53169f4df50bd739cdf0df23cff31e330c1cf7f0/minimal/openapi.json) accepts preferences, plugin selection, variables, notes and tasks. Plugin selection represents desired state only. Supply only portable, nonsecret variables. Numeric values must be safe integers. The SDK never reads the host variable store. Server rejections expose the HTTP status only. The SDK caps decoded response bodies at 4 MiB and rejects unknown document and backup versions.
