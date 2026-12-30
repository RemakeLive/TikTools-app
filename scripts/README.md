# Scripts

Most scripts use TypeScript with Bun. Node-based CI tooling uses plain JavaScript modules; platform-specific Linux automation uses shell scripts.

## Runtimes

- **Bun** runs the TypeScript scripts (`task.ts` at the top level; the rest under the `ci/`, `build/`, `dev/` and `release/` cohorts).
- **Node** runs the dependency-free CI selector, Cargo wrapper, release helpers and their JavaScript tests, including jobs that run before Bun setup. Keep those helpers as `.mjs` so they can run without workspace packages or a transpiler.
- **Node 22.18 or newer** runs the Termux scripts and the Windows PE checker. Node runs
  these files directly with native type stripping, so they need no build step. Termux
  ships Node, not Bun.

Most scripts are not run directly: use `bun scripts/task.ts <task>` (see `bun scripts/task.ts tasks`),
which also exposes the `package.json` scripts `start`, `dev`, `build`, `lint`, `ci` and `test`.

Frontend lint combines `ci/lint-custom.ts` with the Vize content mapper on TypeScript 7.1.
The frontend and demo builds use the Vize Vite plugin. The root
TypeScript configuration is the source of truth for Vite module aliases.
Run `bun scripts/task.ts frontend-typecheck:vize` for types alone. Documentation checks live in RemakeLive/remakelive-studio-site.

`ci/ci-scope.mjs` selects CI domains from the compared paths. For a change confined
to Bun library tests (including installer and provider packaging fixtures),
`frontend-checks` runs the existing Bun suite without building the native host.
Production build and release scripts, native integration and cross-platform
tooling test exceptions, shared lockfiles and unknown paths retain the full
fallback. See [#428](https://github.com/RemakeLive/remakelive-studio/issues/428).

## Run the Web app, Stage and RemakeBackend locally

Run `bun scripts/task.ts web-app local` after `bun ci`. The launcher uses the trusted checkout at `~/Documentos/GitHub/RemakeBackend`. On other machines set `REMAKE_BACKEND_DIR` to its root. Use revision `a46a756ed56b92b978056f7ade2de4b8136dee86` or a compatible successor for chat command, Kick reward and KICKs gift filters. The first build requires Cargo and the dependencies for the hosted profile.

1. Open the printed demo URL and click **Go to app**, or open the printed app URL directly. The local site and backend use loopback ports 4175 and 4180. Stop the launcher before running browser tests on the same ports.
2. Use only the disposable Playwright fixture account `creator@example.test` with the synthetic password `web-test-password`. Each start creates a new temporary database.
3. Connect to `local-test`. The app sends `POST /v1/live/tiktok` with `{"uniqueId":"local-test"}` to the account backend. The account session is sent only as a bearer token in the `Authorization` header. The local backend runs in `web_dev` mode with a private store and streams synthetic chat, gift and follow events as newline-delimited JSON every two seconds. This setup supports only the fixture channel and requires no TikTok credentials.
4. Install Stage Alerts, select a trigger and edit the message. **Test** sends one example. Copy the overlay URL to a separate browser profile or a browser source in your streaming app and enable **Send new events to the overlay** to watch matching events. Reloading the player skips earlier messages.
5. Stop with Ctrl+C. This stops the local services and removes the temporary build and database. Overlay URLs expire with the database.

For automated coverage, run `bun x --no-install playwright test -c playwright.web.config.ts --workers=1` with Chromium installed. The suite starts its own temporary backend.

For a desktop session without a cloud account, [run the local Stage player](dev/stage-local.md).
It accepts the same project file and reads either LIVE events or the alerts emitted by the desktop plugin.

### Check browser access before signing in

While the local workspace is running, use a second terminal.

```sh
bun scripts/dev/web-app-preflight.ts --backend http://127.0.0.1:4180 --site http://127.0.0.1:4175
```

To check the published Pages origin against the official backend manually, run `bun scripts/dev/web-app-preflight.ts --public`.
The command checks CORS with `OPTIONS` for registration, sign-in, document and catalog reads, TikTok LIVE and sign-out. It expects HTTP 403 for an unlisted origin. It then sends a bodyless `POST /v1/live/tiktok` and requires HTTP 401 before channel validation. Neither mode sends credentials or channel names, creates an account or starts a stream. The check stops at the first failure.
Use the local browser suite above to verify authentication and workspace behavior. Run `bun test ./tests/bun/scripts/web-app-preflight.test.ts` for the offline checks with simulated responses.

## Cohort scripts

| Script | Runtime | Purpose |
| --- | --- | --- |
| `task.ts` | Bun | Task runner: build, test, lint, CI, site, release and plugin tasks |
| `ci/audit-upstream-urls.ts` | Bun | Checks canonical upstream URLs and their allowlist |
| `ci/frontend-ci.ts` | Bun | Runs frontend checks and the built-app browser suite |
| `ci/ci-merge.mjs` | Node | Reuses successful CI for the exact tested PR merge |
| `ci/generate-ci-rust-map.mjs` | Node | Generates the workspace reverse dependency map used for CI scope |
| `build/generate-utility-css.ts` | Bun | Compiles and checks generated utility CSS bundles |
| `ci/check-plugin-ui-host-resources.ts` | Bun | Checks the installed browser tour against the embedded SDK runtime |
| `build/install-tools.ts` | Bun | Installs the pinned standalone developer tools |
| `release/refresh-provider-releases.ts` | Bun | Refreshes pinned standalone provider releases |
| `dev/test-plugin-frame.ts` | Bun | Runs the external plugin UI inside a local browser fixture |
| `dev/start-dev.ts` | Bun | Desktop dev loop: allocates a Vite port, then launches the desktop host against it |
| `dev/start-web-dev.ts` | Bun | Headless dev loop: a control host plus the Vite server for browser work |
| `dev/start-packaged.ts` | Bun | Builds `dist/web` and launches the desktop host through the packaged-asset path |
| `build/sync-web-assets.ts` | Bun | Replaces the `web/` directory a packaged host reads with a fresh copy of `dist/web` |
| `build/cargo-with-linker.mjs` | Node/Bun | Cargo wrapper for platform linkers/caches and explicit `--forge` experiments (Windows x86-64 requires `mold-link`) |
| `ci/install-windows-mold.ps1` | PowerShell | Downloads and verifies mold 3.1.0 (`mold-link.exe` / `mold-lib.exe`) for Windows CI and local builds |
| `ci/rust-test-sharded.ts` | Bun | Builds once and runs Rust tests in parallel processes |
| `ci/lint-custom.ts` | Bun | Project-specific lint rules (disclosure primitive, test tokens and readability, imports with four or more parent directories) |
| `build/generate-contracts.ts` | Bun | Generates the TypeScript automation event contracts (`bun scripts/task.ts contracts`) |
| `ci/check-tiktok-signer-revision.ts` | Bun | Checks that Cargo pins the expected TikTok signer crates and revision |
| `ci/ci-scope.mjs` | Node | Decides which CI gates a change needs from its changed paths |
| `ci/ci-result.mjs` | Node | Verifies results of the selected CI gates |
| `release/ensure-cargo-packager.mjs` | Node | Installs the pinned release packager when needed |
| `ci/verify-tls-providers.mjs` | Node | Checks native TLS provider feature graphs |
| `release/check-version.ts` | Bun | Validates that Cargo, `package.json`, the tag and the binary agree on one version |
| `release/bump-version.ts` | Bun | Bumps the version across every manifest |
| `release/release-cut.ts` | Bun | Prepares a version branch for review. Repeat on the merged, up-to-date remake branch to tag and watch the official release. |
| `release/release-watch.ts` | Bun | Follows a release workflow; `--replacement-site-run` verifies a newer deployment separately when the recorded run was cancelled |
| `release/refresh-docs-releases.ts` | Bun | Refreshes the documentation releases snapshot from the GitHub API |
| `release/package-release.ts` | Bun | Stages and archives the portable release and its bundled LIVE providers |
| `release/stage-bundled-providers.ts` | Bun | Stages signed LIVE providers alongside the local CLI and desktop executables |
| `release/export-tiktok-provider.ts` | Bun | Writes a standalone TikTok provider source checkout |
| `release/sign-provider-package.mjs` | Node | Creates a signed provider package and exports a raw public key |
| `release/package-installers.ts` | Bun | Packages installers from the already verified staging tree |
| `release/package-backend-release.ts` | Bun | Packages the public Rust crates, SDK contracts and Rust documentation |
| `release/check-release-assets.ts` | Bun | Validates the exact release artifact inventory and writes SHA-256 checksums |
| `release/publish-backend-crates.ts` | Bun | Verifies and publishes registry packages in the opt-in release job |
| `release/smoke-appimage.ts` | Bun | Starts an AppImage with disposable data and waits for the real frontend |
| `release/check-windows-pe.ts` | Bun or Node | Confirms a Windows executable uses the GUI subsystem |
| `release/generate-update-manifest.ts` | Bun | Signs or verifies the upstream-format update manifest for release assets |
| `release/stage-update-channels.ts` | Bun | Stages an authenticated stable/beta update-channel snapshot for deployment |
| `build/assemble-site.ts` | Bun | Assembles `dist/site` (docs, demo and landing) with build provenance |
| `build/check-site.ts` | Bun | Validates links and assets of the assembled site |
| `dev/preview-site.ts` | Bun | Serves `dist/site` on loopback for preview (`TIKTOOLS_SITE_PORT`) |
| `release/publish-site.ts` | Bun | Publishes the site and update feeds to the `gh-pages` branch with checked writes |
| `build/build-plugin.ts` | Bun | Builds and packs a plugin for a target (`.plugin` archive) |
| `dev/dev-plugins.ts` | Bun | Stages development plugins into `.dev-plugins` |

## Documentation paths

Documentation lives in RemakeLive/remakelive-studio-site. This repo publishes the
data it renders: `scripts/build/generate-site-artifacts.ts` emits
`api/v1/site-api.json` (demo/tours/showcase/component APIs) plus the
RPC/CLI/event contracts from `contracts/`, and the manual
`Demo and site artifacts` workflow publishes `demo/` + `api/` under the
app-owned `site-manifest.app.json`.

## `tools/`

Opt-in diagnostics, capture and development utilities. Run direct scripts from the checkout root.

| Script | Runtime | Purpose |
| --- | --- | --- |
| `test-literals.ts` | Bun | Read-only report of identifier literals that unit tests repeat |
| `collaboration-lab.ts` | Bun | Prepares an isolated host for manual two-PC HTTPS/WSS acceptance |
| `profile-live-memory.ts` | Bun | Opt-in process-tree RSS sampler for LIVE memory profiling |
| `run-live-webview-benchmark.ts` | Bun | Runs one isolated Wry/Vue synthetic case and records memory |
| `plugin-tour-testbed.ts` | Bun | Starts a plugin guided-tour browser testbed (`bun scripts/task.ts plugin-tour-testbed`) |

## `lib/`

Helpers imported by the scripts above (never run directly).

| Module | Purpose |
| --- | --- |
| `checkout-provider.ts` | Checks out the standalone provider for local builds |
| `contracts/catalog.ts` | Reads the exported automation event catalog |
| `contracts/sampling.ts` | Generates sample values from JSON Schema |
| `contracts/schema.ts` | Shared automation contract schema helpers |
| `dev-control.ts` | Local control socket client for development scripts |
| `dev-plugin-sources.ts` | Locates and stages development plugin sources |
| `dev-ui-watch.ts` | Rebuilds development plugin UI when source files change |
| `devkit.ts` | Resolves the pinned plugin devkit and its artifact protocol |
| `frontend-e2e-path.ts` | Defines the separate browser-test build directory |
| `plugin-web-sdk.ts` | Resolves installed plugin UI and SDK browser packages |
| `provider-packaging.ts` | Builds and stages provider artifacts for packaging |
| `provider-release.ts` | Downloads and verifies pinned provider releases |
| `standalone-tools.ts` | Verifies and resolves standalone development tools |
| `utility-css-bundles.ts` | Ordered recipe manifests for utility CSS builds |
| `appimage-process.ts` | Starts and owns an AppImage wrapper process and its WebKit descendants |
| `appimage-smoke.ts` | Argument parsing and launch modes for the AppImage smoke test |
| `build-provenance.ts` | Git-derived provenance (commit, dirty state) for docs and demo builds |
| `cli-args.ts` | Strict shared option/flag parsing for script entrypoints |
| `cloud-e2e.ts` | Browserless cloud signup, sign-in and desktop-handoff helpers |
| `dev-launch.ts` | Dev host constants, free-port allocation and readiness waits |
| `dev-orchestrator.ts` | Shared development startup ownership, plugin staging and child-process cleanup |
| `external-plugins.ts` | Locates the optional `plugins-example-tiktools` checkout |
| `bounded-build.mjs` | Runs a native build with a time budget |
| `release-site-run.mjs` | Resolves the site deployment associated with a release |
| `forge-compiler.mjs` | [Strict Forge compiler experiment](../docs/internal/forge/compiler-backend.md) with separate output and a time budget |
| `fs-artifacts.ts` | Artifact walking, hashing, checked writes and scoped temporary directories |
| `git-tools.ts` | Shared Git revision, dirty-state and GitHub remote helpers |
| `host-message-contract.ts` | Reads native display keys for tests without duplicating schemas |
| `napi-vm.ts` | Shared napi-vm steps: compile the guest and prepare native addons |
| `plugin-build.ts` | Plugin crate and UI build helpers |
| `plugin-manifest.ts` | Shared plugin manifest validation and typed reads |
| `plugin-id.ts` | The plugin id contract shared with the host and the plugin schema |
| `plugin-targets.ts` | Plugin build target detection and mapping |
| `process-memory.ts` | Cross-platform process-tree memory and activity probing |
| `process-node.mjs` | Synchronous UTF-8 child output for dependency-free Node CI and Termux |
| `process-runner.ts` | Bun child process execution with cancellation, signal forwarding and synchronous build hooks |
| `site-config.ts` | Site base path normalization shared by docs, demo and previews |
| `static-server.ts` | Traversal-safe loopback static artifact server |
| `site-tasks.ts` | Site, docs and demo task definitions |
| `task-registry.ts` | Task registry, including plugin-contributed `cliCommands` tasks |
| `test-runner.ts` | Targeted test selection for `bun run test` |
| `test-shards.ts` | Stable, balanced partitioning of test names into shards |
| `update-channel.ts` | Decides which update feed heads may advance |
| `verify-installers.ts` | Verifies the produced installers and their patched binaries |
| `verify-update-command.ts` | Resolves the command that verifies the update manifest |

### Portable JavaScript guests

A napi-vm package with `compilerOptions.noEmit` set directly to `true` in
`tsconfig.json` uses TypeScript to check sources and Bun to bundle
`src/index.ts` as `dist/index.js` for the VM. Install the plugin checkout's
locked dependencies first. Without native addons the packager preserves the
manifest's supported operating systems and omits the native target flag.
Development staging builds and copies the WebView when the manifest has one.

## `e2e/`

See [`e2e/README.md`](e2e/README.md).

| Script | Purpose |
| --- | --- |
| `e2e/two-workspace-sync.ts` | Two headless workspaces sign in to a local backend and sync a change (`bun run e2e:sync`) |
| `e2e/login-instance.ts` | Signs a desktop or headless instance in to the local backend without a browser |

## `termux/`

Run with Node from the checkout root.

| Script | Runtime | Purpose | Invoked by |
| --- | --- | --- | --- |
| `termux/check.ts` | Node | Toolchain check and `cargo check -p tiktools-cli` on Termux | `node scripts/termux/check.ts` |
| `termux/doctor.ts` | Node | Environment report and standalone CLI checks | `node scripts/termux/doctor.ts` |
| `termux/test.ts` | Node | Test matrix with an isolated `TIKTOOLS_HOME` | `node scripts/termux/test.ts` |
| `termux/smoke.ts` | Node | Standalone CLI smoke test: IPC, signals, stdio, sandbox | `node scripts/termux/smoke.ts` |
| `termux/common.ts` | Node | Helpers shared by the Termux scripts (not run directly) | imported by the Termux scripts |

`termux/web-smoke.mjs` is a separate JavaScript check for the local web pairing page.

## Local Forge store trial

Run `bun scripts/ci/forge-store-trial.ts` on Linux x86-64 from a trusted checkout
after fetching the locked Cargo dependencies. Use the verified Forge distribution
in `~/.forge` or set `TIKTOOLS_FORGE_DIST`. The trial checks the application pins,
then runs the aggregation tests in five fresh target directories. Only the warm
offline build shares a local store with the writer.

A temporary loopback endpoint accepts up to 32 MiB of object data. The reader
has no write access. The last run closes the endpoint to check that the build
still succeeds. Objects, test credentials and build output are ephemeral.
Each JSON line reports wall seconds, test count, reused and compiled units,
object counts and payload bytes. GET hits and misses measure object requests.
They differ from compiler unit reuse. Compare only matched runs on the same
host. This experiment leaves Actions credentials and the offline adapter unchanged.

## Linux shell entry points

- `ci/check-rust-dependencies.sh` verifies pinned cargo-deny and cargo-machete tools and checks the Rust workspace on Linux x86-64.
- `ci/select-metadata-cargo.sh` selects an installed Cargo for metadata-only jobs, installing the CI pin if needed.
- `ci/install-linux-deps.sh`: installs native build dependencies in Linux CI.
- `ci/with-ubuntu-apt.sh`: wraps Ubuntu dependency installation for CI.
- `release/verify-live-feed.sh`: verifies the published feed during release and recovery.
- `ci/forge-pilot.sh`: runs and measures the CI Forge pilot.
- `ci/verify-forge-pilot.py`: checks the measured Forge pilot results against the recorded CI baseline (Python).

## Other

`appimage/linuxdeploy-plugin-tiktoolswebkit.sh` stays a shell script on purpose: linuxdeploy executes it on Linux packaging hosts only, and `package-installers.ts` copies it into the packager cache. `appimage/gstreamer-plugins.txt` lists the GStreamer plugins bundled into the AppImage. AppImage builds also need `gtk-encode-symbolic-svg` and an SVG loader (`libgtk-3-bin` and `librsvg2-common` on Ubuntu) to generate native title bar fallbacks for desktops with SVG-only icon themes.

## Bundle LIVE providers

Portable packaging downloads only the signed providers named in `providers.lock` under `defaultBundle` by default. Set `TIKTOOLS_BUNDLED_PROVIDERS=org.remakelive.twitch` for a Twitch-only bundle or supply a comma-separated list of IDs. The launcher in
`providers/tiktok` pins a commit of [the standalone provider](https://github.com/RemakeLive/remakelive-studio-provider-tiktok). The release pin in
`providers.lock` fixes the manifest version, protocol and signer revision.
Packaging verifies the manifest digest, Ed25519 signature and executable SHA-256 before staging. See [provider releases](../providers/README.md#signed-binary-distribution) for the release and cache policy.

Desktop development stages the same selection automatically. For a direct CLI
or desktop launch, run `bun scripts/release/stage-bundled-providers.ts` first. Pass
`--release` when launching a locally built release binary. Each provider is
staged in `providers/<id>` next to the chosen build profile.

Set `TIKTOOLS_TIKTOK_PROVIDER_SOURCE` to a local provider checkout containing
a compatible `provider.json`, `Cargo.toml` and `Cargo.lock` to build that
checkout. Use `TIKTOOLS_NO_BUNDLED_PROVIDERS=1` to stage an empty provider
directory for the portable release or development build.

### Build the provider outside RemakeLive Studio

The export fetches the pinned Git commit, including fixtures, lockfile and the shared SDK pin. It requires network access.
Cargo can then resolve the provider without the RemakeLive Studio checkout.

```sh
bun scripts/release/export-tiktok-provider.ts ../tiktools-provider-tiktok
cargo build --manifest-path ../tiktools-provider-tiktok/Cargo.toml --release --locked --bin tiktools-provider-tiktok
```

Make signer changes in the upstream repository. Update the revision and lockfile
in the provider repository, then point `TIKTOOLS_TIKTOK_PROVIDER_SOURCE` at
that checkout to use it in desktop development or portable staging.

### Sign and install a local provider

Use an Ed25519 private key in unencrypted PEM format. The example keeps the
test profile and signing key in a new directory. Install reads 32 raw public
key bytes from the profile's trusted-key folder. The provider package carries
the executable, its manifest, and the raw detached signature.

```sh
export TIKTOOLS_HOME="$(mktemp -d)"
keys="$TIKTOOLS_HOME/data/providers/trusted-keys"
mkdir -p "$keys"
(umask 077 && openssl genpkey -algorithm ED25519 -out "$TIKTOOLS_HOME/local.pem")
node scripts/release/sign-provider-package.mjs public-key "$TIKTOOLS_HOME/local.pem" "$keys/local.pub"

cargo build --locked -p tiktools-provider-mock
node scripts/release/sign-provider-package.mjs sign providers/mock/provider.json \
  target/debug/tiktools-provider-mock "$TIKTOOLS_HOME/local.pem" "$TIKTOOLS_HOME/mock-package"
bun run tiktools provider install "$TIKTOOLS_HOME/mock-package" local --first-rollback none
```

For TikTok, use `providers/tiktok/provider.json` and the executable built with
`cargo build --locked --manifest-path providers/tiktok/Cargo.toml --bin tiktools-provider-tiktok`.
Use the Windows executable's `.exe` filename on Windows. Sign on the intended
host platform so the manifest carries its target and the copied executable's
SHA-256. The tool requires a new package directory and a new public key file.
Keep the private PEM outside the package when sharing the signed files.

### Cargo cache measurements (#223)

Times in seconds from Actions job logs, measured from cache lookup or
save-key selection to completion (including extraction or compression and
transfer). Linux and Windows cache Cargo inputs. The MSRV column measures
only its separate compiled dependency archive. A dash means no save.

| Actions run | Linux restore/save | Windows restore/save | MSRV restore/save |
| --- | ---: | ---: | ---: |
| [remake 51055782612](https://github.com/RemakeLive/remakelive-studio/actions/runs/51055782612) | 20.0/12.2 | 19.2/35.1 | miss/7.3 |
| [#489 first](https://github.com/RemakeLive/remakelive-studio/actions/runs/51058561117) | 25.6/– | 20.0/– | miss/– |
| [#489 update](https://github.com/RemakeLive/remakelive-studio/actions/runs/51069982498) | 15.8/13.8 | 19.8/– | miss/– |
| [remake 51073677303](https://github.com/RemakeLive/remakelive-studio/actions/runs/51073677303) | 27.5/13.4 | 19.1/30.6 | miss/5.0 |
| [#490](https://github.com/RemakeLive/remakelive-studio/actions/runs/51078524903) | 23.8/– | 19.1/– | miss/– |
| [remake 51082553932](https://github.com/RemakeLive/remakelive-studio/actions/runs/51082553932) | 19.6/14.4 | 21.8/51.8 | miss/6.9 |

Both #489 runs restored the same Linux (1,287,051,484 bytes) and Windows
(614,967,631 bytes) inputs. The update saved 1,287,072,390 bytes on Linux.
The next two remake runs saved 1,286,984,082 and 1,287,064,786 bytes on Linux,
616,283,003 and 616,332,705 on Windows, and 435,056,191 and 422,168,753 for
MSRV. [#491](https://github.com/RemakeLive/remakelive-studio/actions/runs/51084472691)
restored the last Windows inputs in 24.2s and the MSRV job restored the last
Linux inputs in 23.6s. Compiled MSRV misses alone cannot establish eviction.

Keep the current single Linux input writer and push-only Windows and MSRV
saves. Preserve runner, compiler and profile boundaries. The historical
full-target saves cost 124s and 146s for 6,479,560,933 and 6,742,027,535 bytes
on #207 and #222. A [remake restore](https://github.com/RemakeLive/remakelive-studio/actions/runs/48933750511/job/150502086055)
took 199s. Restoring full targets on PRs would need matched compile savings
to justify that cost. These observations support keeping the current policy
without claiming a wall-clock speedup or changing coverage.

### Cloud wire contract updates (#171)

RemakeBackend owns the wire types, portable collection rules and version
changes. RemakeLive Studio consumes that exact Git revision from the workspace
manifest and keeps native preferences, storage and session handling local.
Test changes in the backend checkout with `cargo test --locked -p cloud-contracts`.
Update the app revision and Cargo.lock together, then run
`bun scripts/task.ts rust test --locked -p tiktools-cloud-sync`.
The portable test exercises the backend validator and the desktop adapter
on the same v2 snapshot, including v1 preferences, additive plugin settings
and unsupported versions. Preserve local extensions outside the wire data.
The workspace test also round-trips the shared v1 template with the optional
variables collection. To verify both consumers, use a clean backend worktree
at the pinned revision. Compare the app fixture in
`tests/fixtures/migrations/v1/templates/minecraft-gift-command.tiktemplate.json`
with the backend copy in `tests/fixtures/templates/` using `cmp`. Stage the
matching fixture at the app-relative path in that temporary checkout.
Copy `crates/tiktools-cloud-sync/tests/contract/workspace.rs` into that worktree
at `crates/cloud-contracts/tests/contract/workspace.rs`, add
`include!("contract/workspace.rs");` to a temporary `tests/desktop.rs` in
that crate and run the locked backend tests above. Keep this harness in the
temporary worktree only.
For rollback restore the previous revision and lockfile together, rerun
the same suites and check payload compatibility before deployment.

### Repeatable Rust CI measurements (#159, #232, #234, #322, #430)

Use the latest attempt of a successful full run. The report refuses partial
job pages, mixed attempts, missing lanes and failed runs. It prints elapsed
seconds for each successful step, from first job start through the required
check, and summed runner seconds across the workflow, excluding queue time.
It does not download logs or need any remote store credentials.

```sh
gh api 'repos/RemakeLive/remakelive-studio/actions/runs/51089321673/jobs?filter=latest&per_page=100' |
  node scripts/ci/rust-lane-report.mjs
```

| Run | Required check | Runner sum | Linux Forge | Windows Forge | MSRV |
| --- | ---: | ---: | ---: | ---: | ---: |
| 51055782612 | 729 | 2075 | 667 | 698 | 331 |
| 51058561117 | 652 | 1726 | 629 | 311 | 448 |
| 51069982498 | 664 | 1507 | 622 | 261 | 274 |
| 51073677303 | 744 | 1790 | 716 | 421 | 276 |
| 51082553932 | 867 | 2237 | 686 | 824 | 355 |
| 51089321673 | 551 | 1696 | 522 | 260 | 275 |

On 51089321673 the Actions store restore took 65s on Linux and 45s on
Windows. Linux workspace tests took 183s, Clippy 49s, optional local browser
37s, CLI build and verification 34s and desktop build 33s. Windows CLI and
desktop build with subsystem verification took 139s. The MSRV workspace
check took 79s and client/CLI testing 131s. These step times include
execution overhead. Runs have different inputs and cache states. Use them
as a baseline only. A build layout change still needs matched cold and warm
inputs, unit-level comparison and preserved test coverage. Remote store and
release packaging performance remain unmeasured.

### Runtime boundaries

- Run `bun test tests/bun/scripts/runtime-pins.test.ts tests/bun/scripts/web-sdk-artifacts.test.ts`
  to verify the Rust SDK, JS runtime and headless host dependency graph,
  compare the host client version, and load packaged plugin exports. For
  rollback restore the previous source pins, provenance and both lockfiles together
  before running `bun ci` and the same checks.
- `bun scripts/ci/check-plugin-distribution.ts` downloads the pinned SDK
  and UI archives from GitHub Releases and verifies their SHA-256 checksums.
  Publish new versions in the standalone SDK repository.
- Linux, Windows and macOS use the first-party `remakelive-native` tray API
  (GIO StatusNotifierItem, Win32 notification icon, and AppKit status item).
  Windows retains Muda solely for its main-window menu bar.
  Keep the WebView GTK dependencies separate.
  Run `bun scripts/task.ts rust test -p tiktools-desktop tray`.
  For the integration check, build the frontend and desktop binary and run
  `/usr/bin/python3 tests/shell/linux-tray.py target/debug/tiktools-desktop`
  with Python D-Bus and GI, dbus-run-session, Xvfb, xauth, Openbox and
  xdotool installed. A temporary StatusNotifierWatcher checks the icon,
  hide, primary activation, Show and Quit over two fresh app starts.

### Reproducing the CI timing window

Run `node scripts/ci/rust-lane-window.mjs jobs/*.json` on complete first-attempt
jobs responses fetched as above, one file per successful full workflow run.
The report refuses duplicate run IDs and retries. It uses nearest ranks,
counts a step only when it ran successfully and lists required checks taking
at least 30 minutes. Step names stay separate across workflow revisions.

On December 21–22, 2026, 35 of the 42 green first attempts in the latest 70
CI runs included all four lanes. Seven lacked a successful Linux Forge lane.
The window spans [50880181012](https://github.com/RemakeLive/remakelive-studio/actions/runs/50880181012)
through [51094986595](https://github.com/RemakeLive/remakelive-studio/actions/runs/51094986595).
These are elapsed seconds, excluding initial queue time. Failed and partial
runs are outside this baseline.

| Measurement | Samples | p50 | p95 |
| --- | ---: | ---: | ---: |
| First start through required check | 35 | 542 | 744 |
| Summed runner time | 35 | 1555 | 2075 |
| Linux workspace tests | 35 | 209 | 269 |
| Linux Clippy | 35 | 25 | 94 |
| Linux local browser feature | 35 | 17 | 59 |
| Linux CLI build and verification | 35 | 8 | 50 |
| Linux desktop link and build | 35 | 9 | 49 |
| Windows strict Forge build and GUI check | 35 | 143 | 191 |
| MSRV workspace check | 35 | 75 | 104 |
| MSRV client and CLI tests | 35 | 129 | 178 |
| MSRV compiled dependency restore | 11 | 0 | 6 |
| Linux compiled Forge restore | 35 | 54 | 63 |
| Windows compiled Forge restore under the current step name | 11 | 65 | 81 |
| WebKitGTK broker smoke | 11 | 37 | 47 |
| WebView2 broker smoke | 11 | 195 | 243 |

The required check p99 was 867s, the maximum at this sample size. No run
crossed 30 minutes. Prioritize measuring test compilation and WebView2
setup before changing coverage. Cache step duration cannot establish a hit.
Use matching toolchains, feature sets, fingerprints and known cache states
for a cold/warm comparison. These observations do not measure release builds
or a private remote store.

### Runtime and demo verification

- After `cargo fetch --locked`, compare the pinned JS client inventory with
  published asset digests. Run
  `gh api repos/RemakeLive/remakelive-studio-js-runtime/releases/tags/v0.1.2 | node scripts/ci/check-js-release.mjs`.
  Use the tag in the pinned client's `runtimes.lock` after an upgrade.
  All six targets, the inventory, its signature and public key matched for
  v0.1.2. Its release commit `6dcbaca639ad6622c18c778fdc47e9a416747fc5`
  locks rquickjs 0.15.0. The client build still verifies the signature and
  selected binary. An Android device run is a separate check.
- The published demo uses fictional events. To enable the standalone relay
  toggle during development, start a trusted, guest-only local relay and run
  `TIKTOOLS_DEMO_RELAY_ORIGIN=http://127.0.0.1:8123 bun x --no-install vite --config src/web/demo/vite.config.ts`.
  Replace 8123 with its port. The service must allow the demo origin and
  support POST `/v1/connect`, POST `/v1/snapshot`, `/v1/live` WebSockets and
  GET `/v1/discovery/channels`. The local backend test suite starts its own
  fictional relay. To roll back, stop Vite and restart without the variable.
  The official guest relay can be selected explicitly with
  `TIKTOOLS_DEMO_RELAY_ORIGIN=https://live.remakelive.stream` for an opt-in test build.
  Never publish local development builds. Ordinary Pages builds omit this setting.

## Review an offline LIVE migration

Use an unsigned owner export containing exactly `actions` and `events` arrays,
a v1 rule template, or a v1 profile with embedded templates.
Do not pass a database, a signed bundle, a sync envelope or a delegated approval.
The tool never writes to an active profile. Keep the output directory private.

```sh
bun scripts/tools/migrate-live-v1.ts definitions.json
bun scripts/tools/migrate-live-v1.ts definitions.json new-directory --confirm
bun scripts/tools/migrate-live-v1.ts new-directory --restore restored-copy.json
```

Use a local filesystem with hard-link support. The preview reports IDs only. The output directory contains the original
bytes, a versioned report with a SHA-256 checksum and a separate definitions file for owner review.
Active catalog aliases acquire an exact platform condition. OR alternatives
retain their own groups and capture order. An exact platform condition
in an AND list or in every alternative is reused in place, even at the 12-filter limit.
An exact equality check on `event.type` against the original trigger follows the
new trigger. Other type checks, aliases on that check and lists need review.
Automatic conversion supports typed
logs, static delays and point adjustments with fixed amounts. Viewer IDs and
messages can use literal text and user or data fields. Scripts, plugin actions,
untyped actions, inactive triggers, ambiguous references
and rules with insufficient filter capacity stay unchanged for review. Keep
the original until the reviewed definitions pass local tests. This command
does not transform stored scores or plugin subscriptions.

For templates and profiles the output keeps the original import shape. Check
`definitions.json` with `tiktools --standalone --json template import FILE --dry-run`
or `template profile-import FILE --dry-run` in a disposable profile. Verify
that every alternative requires the original platform. Profile report IDs
include the zero-based entry position.

Importers before 4.8.0-alpha.3 can discard `anyOf`. By default, templates relying on groups
stay unchanged for review. If all destination clients preserve groups, pass
`--template-groups` for both preview and conversion. This allows OR rules,
grouped filters and full root lists to retain the original provider restriction.
Never send that output to a client that drops groups.

```sh
bun scripts/tools/migrate-live-v1.ts --template-groups profile.json
bun scripts/tools/migrate-live-v1.ts --template-groups profile.json new-directory --confirm
```
