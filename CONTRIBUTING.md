<span id="contributing-to-tiktools-"></span>

# Contributing to RemakeLive Studio

This guide is for source contributors. RemakeLive Studio uses Vue/Bun for the frontend
and a Rust Winit/Wry desktop host around AppCore. Keep changes focused and
preserve the shared typed control surface, runtime boundaries and existing
owners' work. User installation belongs in the
[user documentation](https://remakelive.stream/remakelive-studio/en/user/installation.html).

<span id="supported-toolchain-"></span>

## Supported toolchain

- Bun 1.5.0, pinned by `package.json`, and Node.js compatible with the locked
  Vite toolchain.
- Rust 1.100.0 or newer. Native CI uses Rust 1.100.1 and checks MSRV 1.100.0.
- Windows: MSVC Build Tools, WebView2 and native Strawberry Perl for vendored
  OpenSSL. Windows x86-64 builds require mold 3.1.0 (`mold-link.exe`) for
  linking in both local builds and CI. `.cargo/config.toml` and the Cargo
  wrapper select it. Run `./scripts/ci/install-windows-mold.ps1` in PowerShell
  to install the verified release under `%LOCALAPPDATA%\TikTools\mold-3.1.0`,
  where the Cargo wrapper discovers it automatically. For direct `cargo`
  commands, add that directory's `bin` folder to PATH. You can also install
  from [rui314/mold v3.1.0](https://github.com/rui314/mold/releases/tag/v3.1.0)
  (`mold-3.1.0-x86_64-windows.zip`), which includes `mold-lib.exe` for creating
  static libraries consumed by `mold-link`.
  MSYS/Cygwin Perl is unsuitable for this MSVC build path.
- Linux desktop development: GTK 3, WebKitGTK 4.1, ALSA, libxdo
  and `pkg-config` development packages. Use the current CI dependency list
  and [platform setup](https://remakelive.stream/remakelive-studio/en/developer/setup.html).
- Android/Termux: use the native Android Rust toolchain and the
  [platform guide](https://remakelive.stream/remakelive-studio/en/developer/platforms.html). Desktop WebView
  libraries are not prerequisites for the native CLI.

<span id="setup-and-checks-"></span>

## Setup and checks

Read applicable repository instructions, inspect `git status`, then install
the exact committed dependencies:

```sh
bun ci
```

Use `bun install` only for an intentional dependency change. Preserve both
lockfiles for unrelated work. The docs workspace pins the VizePress release archive in
remakelive-studio-site `docs/package.json`. Its CLI requires Node.js 22.18 or later.
Keep the three dev-server prebundle dependencies aligned with VizePress until
[workspace resolution](https://github.com/RemakeLive/vizepress/issues/11) is
fixed and [the local smoke check](https://github.com/RemakeLive/remakelive-studio/issues/305)
passes without them.

Choose the appropriate edit loop:

```sh
bun run start                 # owned Vite + Wry desktop host (light build)
bun run dev                   # headless host + loopback browser adapter + Vite
bun scripts/task.ts serve     # frontend Vite server only
```

`start` can prepare plugins from a sibling `plugins-example-tiktools` checkout
or `TIKTOOLS_PLUGINS_REPO`. `TIKTOOLS_SKIP_DEV_PLUGINS=1` disables that
preparation; `dev` sets it automatically. Plugin sources, dependencies and
their tests belong to that separate repository. `build` compiles the app's
frontend and desktop binary without bundling external plugins.

Use an isolated `TIKTOOLS_HOME` for native tests or experiments. Stop a running
owner cleanly before starting a competing host, and use the same isolated home
from CLI terminals controlling that host.

Run focused checks during development:

```sh
bun run test web live-batch
bun run test bun automation
bun run test rust tiktools-core batched_likes --features native-tiktok
bun run test --changed
```

Before submitting application changes, run the relevant frontend and Rust
checks with committed lockfiles:

```sh
bun scripts/task.ts contracts --check
bun scripts/task.ts frontend-lint
bun scripts/task.ts frontend-test
bun scripts/task.ts frontend-build
bun scripts/task.ts rust fmt --all -- --check
bun scripts/task.ts rust-lint
bun scripts/task.ts rust test --workspace --locked -- --test-threads=1
```

For faster local iteration, `bun scripts/task.ts rust-test-sharded` builds
workspace test binaries once and runs selected binaries or shards as separate
processes. `TIKTOOLS_RUST_TEST_POOL` and `TIKTOOLS_RUST_TEST_SHARDS` default to 8.
`TIKTOOLS_RUST_TEST_FILTER` filters by target name or source path. Doctests run only
when unfiltered. The runner defaults SQLite synchronous mode to `OFF` and
Linux `TMPDIR` to `/dev/shm` when neither has a caller override. Linux CI uses
strict Forge and serial doctests; Windows Forge CI is experimental.

Use the narrow test runner or `bun run test --changed` while editing. The CI
scope selector omits native jobs for reviewed docs/frontend paths, retains all
gates for native/infrastructure/unknown changes, and fails closed when Git
comparison is unavailable. Reusable callers default to full validation; manual
CI accepts frontend/native/full. Keep SQLite/profile tests serial until their
shared resources are isolated. Site and release recovery run only manually;
recovery defaults to Linux verification without publication. Avoid dispatching
remote workflows for checks already established locally.

### Run CI locally with act

The repository's `.actrc` maps GitHub's `ubuntu-24.04` runner label
to a Noble container. This keeps workflow YAML identical locally
and on GitHub. With Docker running, use an explicit non-publishing CI suite:

```sh
act workflow_dispatch -W .github/workflows/ci.yml --input suite=docs -j changes
act workflow_dispatch -W .github/workflows/ci.yml --input suite=frontend
```

Override the image with `-P ubuntu-24.04=<local-image>` if you
already have a compatible prewarmed container. When adding a new Linux runner
size, add its mapping in `.actrc`. Forge requires Ubuntu 24.04 or an equivalent
compatible environment; a generic `ubuntu-latest` container is not a substitute.
Native Windows and its WebView2 tests still require an actual Windows runner.
Local act checks do not replace hosted CI, publishing, or signing validation.
Do not pass release credentials to these development runs.

`frontend-lint` includes Vue type checking and package SDK/UI checks.
`bun run ci` also checks the signer revision, universal widget contracts,
native batched-like regression, optional local-browser adapter, sandbox API
verification and production application build. Browser tests use
`bun run test e2e`; follow the [testing guide](https://remakelive.stream/remakelive-studio/en/developer/testing.html)
for built assets, Playwright browsers and fixture requirements.

Report what changed, which checks ran, their results and any remaining
environment limits. A filter that runs zero tests is not evidence. A fake-host
browser pass does not establish native Wry, real-account or physical two-PC
acceptance. Pull requests to `remake` run the applicable frontend, Rust,
desktop and MSRV jobs. CodeQL runs after CI and release succeed for the
same commit or by manual dispatch.

On Linux x86-64, run `bash scripts/ci/check-rust-dependencies.sh` to reproduce
the Rust job's dependency checks. It verifies the downloaded tools, runs
`cargo deny --locked check` with the workspace policy in [deny.toml](deny.toml)
and checks every workspace member with `cargo machete --with-metadata`.
Review new Git sources and license requirements when changing dependencies.

For changes to the Rust TLS feature graph, run the opt-in provider check:

```sh
node scripts/ci/verify-tls-providers.mjs
```

This checks production and test dependency graphs for both CLI and desktop,
using production defaults and separately `--no-default-features --features tls-ring`.
Ring is the sole TLS provider in both modes. The removed `tls-aws-lc` feature
is replaced by `tls-ring` in custom build invocations.
The HTTPS fixture uses a temporary loopback server and private trust roots,
and rejects an untrusted CA and a wrong server name. It does not launch the
desktop or alter system trust.
Use `--graphs-only` for the fast graph check, or `--check-apps` to also
type-check both app binary targets in each configuration on the current host.
The latter needs the normal desktop build dependencies and does not establish
native GUI acceptance. For a single opt-in binary check below the ten-minute
diagnostic budget, run `node scripts/ci/verify-tls-providers.mjs --check-app cli ring`
(or choose `desktop` and `default`). It checks only those graphs and binary;
run the default command separately for the HTTPS fixture. The verifier stops
the build process tree on timeout and reports separately if cleanup could not
be confirmed. To run all four binary checks and the HTTPS fixture on Ubuntu
24.04, select `verify_tls` when dispatching CI. This opt-in job runs alongside
the selected suite and is skipped on pull requests.

## Test text conventions

Tests must not hardcode translated UI copy: a wording change in any locale
would break unrelated assertions. Use `testMessage(locale, key)` from
`src/web/shared/i18n/test-message.ts` for text rendered by the app, including
labels, tooltips, dialog buttons and table headers. It resolves the six real
catalogs (plus CJK host messages), interpolates parameters and throws on an
unknown key. ESLint rejects string literals inside `locale === ...` ternaries
in test files.

Strings that do NOT belong in that helper:

- values owned by the host, a plugin or a native bridge (error texts, setup
  messages, descriptors) — put them in `src/web/shared/testing/host-messages.ts`
  with an explicit comment about their origin;
- fixture data such as record names, user-typed text, CSS selectors and
  JSON/protocol literals — keep them literal, preferably with a short comment
  explaining they are fixtures rather than UI copy;
- self-tests of the i18n system itself, which intentionally assert exact
  translations.

Prefer structural assertions (`code`, result objects, roles) over exact
message matching when the text comes from outside this repository.

## Documentation and demo maintenance

Temporary agent plans, handoff notes, audit results and benchmark logs belong
under the ignored `dist/reports/` directory, not in tracked documentation.
Move lasting instructions into the maintained guides and remove temporary
reports when their work is finished.

Documentation and the landing page live in
[RemakeLive/remakelive-studio-site](https://github.com/RemakeLive/remakelive-studio-site).
This repo owns the app, the demo (`src/web/demo/`) and the versioned data
contract the site consumes (`api/v1/`).

- Articles, locales, theme and site checks: remakelive-studio-site `docs/`
  (`bun run docs:check`, `bun run docs:build`, `bun run site:build` there).
  Article metadata, revision hashes (`record-review.ts`) and translation
  rules are unchanged; they now run in that repo.
- This repo publishes `demo/` and `api/v1/` to the shared `gh-pages`
  branch under its own manifest (`site-manifest.app.json`) through the
  manual `Demo and site artifacts` workflow; the site repo publishes
  docs under `site-manifest.site.json`. Neither writer touches the
  other's paths.
- After changing RPC/CLI commands or contract sources, regenerate here
  (`bun scripts/build/regenerate-control.ts`), then regenerate the site
  snapshot (`bun scripts/build/generate-site-artifacts.ts`) and copy
  `api/v1/` into remakelive-studio-site `docs/contracts/`.
- The demo must use fictional fixtures and remain usable without native
  IPC, real accounts, production requests or effectful plugin execution.
  Keep demo behavior behind its explicit transport/bootstrap boundary;
  do not introduce demo-only business rules into the production core.

The site publisher and the release-feed writer share the exported
`reapplyWithCas` contract in `scripts/release/publish-site.ts`: fetch the
current head on every attempt, reconstruct only authorized changes, and
use a normal fast-forward push. App publication requires the manual
publish input on `remake`; the feed writer reauthenticates and selects
channels from current signed heads on every retry and never restores an
old snapshot. The release and feed workflows run in `RemakeLive/remakelive-studio`
with the repository workflow token. Each owner
publishes only paths listed in its own manifest; first publication over
a legacy site requires an explicit reviewed ownership seed with hashes
matching the current branch, and the publisher refuses to adopt existing
files implicitly. The local `TIKTOOLS_SITE_ALLOW_DIRTY` flag never
enables production publication.

<span id="security-and-privacy-"></span>

## Security and privacy

Never commit TikTok cookies, session tokens, API keys, private keys, `.env`
files, credentials or generated local databases. Keep session cookies in
memory and omit them from logs, issues, tests and pull requests. Use fake
credentials and isolated profile directories in fixtures.

Preserve caller identity, host capability discovery, scoped grants and native
ownership boundaries. Unknown outcomes require the existing durable receipt
recovery; a new command ID must not silently repeat an effect. Native plugins
and trusted `.node` addons execute in process, and a process boundary is not
an OS sandbox. For frontend changes use `src/web/shared/api/` and shared UI
primitives rather than recreating the retired `src/web/platform` layer.

<span id="releases-and-branch-policy-"></span>

## Releases and branch policy

Release tags are maintainer-controlled. Keep application and packager version
files synchronized through the version task, then verify them against the
staged executable:

```sh
bun scripts/task.ts version check
```

An intentional version change uses `bun scripts/task.ts version bump <version>`;
use the actual reviewed version. Packaging stages the executable, `web/`,
license and README, with separately installed external plugins. Extraction
checks complement real install, upgrade, shutdown and restart tests.

Follow `.github/workflows/release.yml` and the
[release engineering guide](https://remakelive.stream/remakelive-studio/en/developer/releases.html):

- Keep historical tags and published assets immutable. Produce and verify
  checksums before exposing a release. Source tags pin [web SDK release assets](contracts/web-sdk.json)
  by URL and checksum. Run `bun ci` before building Rust targets that include
  core. The host embeds the installed browser resources for offline use.
- Submit dependency changes to the owning repository. Use versioned GitHub
  Releases for web packages and exact Git revisions for Rust libraries.
  Only if upstream access or contribution is impossible may a reviewed
  exception allow an original compressed archive with a documented reason,
  source and checksum. Never commit patches or unpacked dependencies.
- For a signed updater feed, sign package bytes and exact manifest bytes
  using protected secrets and embed only the trusted public key. Without the
  configured repository public key, the workflow may publish assets/checksums
  without an updater feed. Native installer signing is separate; plugin
  publisher keys are also distinct from application updater keys.
- Upload to a draft release, download the uploaded assets and verify their
  exact names and hashes, then publish the verified draft.
- Promote signed update channels only after their referenced assets are
  published and verified. Authenticate existing channel heads, enforce SemVer
  ordering and serialize publishers.
- Use bootstrap only for genuinely absent initial channel heads. Preserve a
  valid feed if signing, upload, verification or publication fails.
- Keep experimental installer gates dependent on their platform acceptance.
  Source versions, release notes and queued or failed jobs are not proof that
  a release or website is published.

Repository administrators should protect `remake` with pull requests, required
applicable status checks and an up-to-date branch; keep force pushes and branch
deletion disabled. Preserve other owners' changes and document any checks
that the local environment cannot run.

The [exact original contributor guide](https://github.com/RemakeLive/remakelive-studio-site/blob/main/docs/internal/archive/CONTRIBUTING.md)
is retained with its hashes in the [migration map](https://github.com/RemakeLive/remakelive-studio-site/blob/main/docs/migration-map.json).

## Preparing Dependabot Cargo updates

When a dependency PR edits a crate manifest, check out its exact head in a
clean worktree. Review the manifest and lockfile diff first. Run the following
from the repository root with the pinned toolchain and an isolated profile.

```sh
bun scripts/build/regenerate-control.ts
git diff -- contracts/control-api.json contracts/cli-help.json contracts/provenance.json
bun -e 'import { checkControlContract } from "./scripts/lib/control-contract.ts"; await checkControlContract()'
bun scripts/task.ts contracts --check
```

The first command builds the CLI with the generator features. Verify any
schema or help changes against the dependency update. A manifest-only
feature or version change can alter just the source fingerprints. Commit the
generated changes to the update branch and rerun **Contracts and site
artifacts**. If the bot branch is read-only, prepare the same update on a
maintainer branch. Resolve build failures before generating the snapshot.
Repeat after Dependabot rebases or rewrites the branch.

## Environment reference

Set overrides before starting the indicated process. Unless specified, paths
come from the active profile or packaged layout. Crash fixtures, benchmark
controls, internal CI selectors, plugin protocol fields and subprocess test
hooks are internal implementation details. The site preview server and its
port configuration live in remakelive-studio-site.

| Audience and reader | Variables | Effect and default |
| --- | --- | --- |
| Operator, host and CLI | `TIKTOOLS_HOME`, `TIKTOOLS_IPC_NAME` | Override profile root and IPC identity. Use matching settings for the host and its CLI. |
| Operator, host paths | `TIKTOOLS_DATA_DIR`, `TIKTOOLS_TEMP_DIR`, `TIKTOOLS_LOG_DIR` | Override database, temporary and log directories individually. |
| Operator, plugin loader | `TIKTOOLS_BUILTIN_PLUGINS_DIR`, `TIKTOOLS_PLUGINS_DIR`, `TIKTOOLS_PLUGIN_DATA_DIR`, `TIKTOOLS_BUNDLED_PROVIDERS_DIR` | Override built-in packages, installed packages, mutable plugin data or bundled providers respectively. |
| Operator, CLI | `TIKTOOLS_LANG`, `TIKTOOLS_SESSION_COOKIE` | Override the system locale for human help or supply private LIVE session material. |
| Operator, SQLite | `TIKTOOLS_SQLITE_SYNCHRONOUS` | FULL by default, NORMAL trades durability for speed. OFF is intended for disposable tests. |
| Operator, points | `TIKTOOLS_POINTS_CACHE_CAPACITY` | Hot viewer capacity at startup, default 10,000. |
| Operator, rankings | `TIKTOOLS_RANKING_PUBLISH_INTERVAL_MS`, `TIKTOOLS_RANKING_CHECKPOINT_INTERVAL_MS` | Publish every 250 ms (50–1,000), checkpoint every 10,000 ms (1,000–300,000). |
| Operator, LIVE shutdown | `TIKTOOLS_LIVE_PUMP_STOP_DEADLINE_MS`, `TIKTOOLS_LIVE_DRAIN_DEADLINE_MS`, `TIKTOOLS_LIVE_INGRESS_STOP_DEADLINE_MS` | Budget for pump stop, graceful drain and emergency stop, respectively 5,000, 10,000 and 5,000 ms. |
| Operator, desktop | `TIKTOOLS_WEBKIT_CPU`, `TIKTOOLS_DIAGNOSTICS`, `TIKTOOLS_THEME` | Set the first for software rendering on Linux, the second for diagnostic logging. The third selects light or dark plugin appearance. |
| Developer, desktop | `TIKTOOLS_DEV_URL`, `TIKTOOLS_FRONTEND_URL`, `TIKTOOLS_WEB_ROOT` | Debug frontend URL, fallback URL and local asset root override. |
| Developer, web launcher | `TIKTOOLS_WEB_PORT`, `TIKTOOLS_DEV_WEB_ADAPTER` | Vite port and launcher-provided local adapter URL. Playwright defaults to port 3000. |
| Test, web app | `REMAKE_BACKEND_DIR` | RemakeBackend checkout for Playwright. The web suite builds minimal-cloud with hosted authentication and runs a disposable store on 127.0.0.1 port 4180. |
| Developer, Manager preview | `TIKTOOLS_MANAGER_LOOPBACK_PORT` | Serve the app preview with the pinned [Manager package](manual/manager.md) on a dedicated local HTTP port. |
| Developer, Cloud | `TIKTOOLS_CLOUD_ORIGIN`, `TIKTOOLS_E2E_CLOUD_ORIGIN` | Debug origin override and feature-gated loopback test origin. Normal builds use the configured Cloud origin. |
| Developer, plugins | `TIKTOOLS_PLUGINS_REPO`, `TIKTOOLS_DEV_PLUGINS_DIR`, `TIKTOOLS_SKIP_DEV_PLUGINS` | Locate the examples checkout, override staged directory or set the skip switch to 1 to disable staging. |
| Developer, staging | `TIKTOOLS_DEV_PLUGINS_ONLY`, `TIKTOOLS_DEV_PLUGINS_SKIP`, `TIKTOOLS_DEV_PLUGINS_RELEASE` | Comma-separated allow, skip and release-build lists. Release defaults to moderation and textintel. An empty release list stages debug builds. |
| Developer, desktop launcher | `TIKTOOLS_DEV_UI_WATCH` | Set to 0 to disable automatic UI reload during development. |
| Developer, tooling | `TIKTOOLS_PREBUILT_TOOLS`, `TIKTOOLS_TOOLCHAIN_REPO`, `TIKTOOLS_TOOLCHAIN_BIN` | Prefer pinned binaries on Linux/Windows x64, set 0 for source builds. Override the sibling toolchain checkout or debug compiler path. |
| Developer, Cargo wrapper | `TIKTOOLS_CARGO_WRAPPER_QUIET`, `TIKTOOLS_KACHE`, `TIKTOOLS_JS_CACHE_DIR` | Suppress wrapper diagnostics, select compiler caching (0 disables) or locate cached JS runtime assets. |
| Developer, Forge | `TIKTOOLS_FORGE_DIST`, `TIKTOOLS_FORGE_BUILD_JOBS` | Absolute verified distribution directory and compilation concurrency (1–3, default 1). |
| Test, Rust runner | `TIKTOOLS_RUST_TEST_FILTER`, `TIKTOOLS_RUST_TEST_PARALLEL` | Comma-separated filters and additional parallel targets. By default run all selected targets with the built-in parallel list. |
| Test, Rust runner | `TIKTOOLS_RUST_TEST_POOL`, `TIKTOOLS_RUST_TEST_SHARDS`, `TIKTOOLS_RUST_TEST_SHARD_THRESHOLD` | Worker pool and shard count default to 8 each (1–16), sharding threshold to 200 tests. |
| Test, browser | `TIKTOOLS_E2E_BUILT_APP`, `TIKTOOLS_E2E_OWN_SERVER`, `TIKTOOLS_E2E_WORKERS` | Select built preview, force a fresh server or override two workers. Defaults to development with server reuse. |
| Test, demo browser | `TIKTOOLS_DEMO_WORKERS`, `TIKTOOLS_DEMO_FORCE_BUILD` | Override the demo Playwright worker count (default 2 locally; CI uses 3). Set the second flag to 1 to rebuild `dist/demo` even when provenance matches a clean HEAD. Dirty trees never reuse a previous demo bundle. |
| Test, CLI | `TIKTOOLS_BIN`, `TIKTOOLS_VERIFY_UPDATE_BIN` | Override the Termux smoke CLI or use an existing update verifier executable. |
| Release, providers | `TIKTOOLS_BUNDLED_PROVIDERS`, `TIKTOOLS_NO_BUNDLED_PROVIDERS` | Defaults to `defaultBundle` in `providers.lock`. Select comma-separated IDs or set the second flag to 1 for an empty bundle. |
| Release, providers | `TIKTOOLS_BUILD_PROVIDERS_FROM_SOURCE`, `TIKTOOLS_TIKTOK_PROVIDER_SOURCE` | Opt into source builds or specify a local TikTok checkout instead of downloading locked binaries. |
| Release, trust configuration | `TIKTOOLS_OFFICIAL_REGISTRY_ROOT_KEYS`, `TIKTOOLS_UPDATE_PUBLIC_KEY`, `TIKTOOLS_TIKTOK_BUNDLE_SHA256` | Registry trust roots, updater verification key and expected provider bundle digest. |
| Release, cut and watch | `TIKTOOLS_RELEASE_REMOTE` | The default remote is `origin`. Both fetch and push must point to `RemakeLive/remakelive-studio`. |
| Web developers | `TIKTOOLS_DEMO_RELAY_ORIGIN` | Opt into a guest LIVE relay for a development demo build. Leave it unset for fictional events. The `web-app local` task clears this override and uses only the local channel for the signed-in workspace. |
| Web developers | `REMAKE_BACKEND_DIR` | Select a trusted RemakeBackend source checkout for local tests. See [the local workspace guide](scripts/README.md#run-the-web-app-stage-and-remakebackend-locally). |
| Release, site assembly | `TIKTOOLS_SITE_BASE`, `TIKTOOLS_SITE_ORIGIN`, `TIKTOOLS_SITE_ALLOW_DIRTY` | Defaults to /remakelive-studio/ on https://remakelive.github.io. Set the last flag to 1 only for a local preview with pending changes. |
| Release, update generator | `TIKTOOLS_RELEASE_MANIFESTS` | Read versions from a recovered checkout. Defaults to the current tree. |
| CI, Forge pilot | `TIKTOOLS_FORGE_STORE`, `TIKTOOLS_FORGE_STORE_PROBE` | Opt into the store or its diagnostic probe with 1. |
