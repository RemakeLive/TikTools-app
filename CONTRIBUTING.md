<span id="contributing-to-tiktools-"></span>

# Contributing to TikTools

This guide is for source contributors. TikTools uses Vue/Bun for the frontend
and a Rust Winit/Wry desktop host around AppCore. Keep changes focused and
preserve the shared typed control surface, runtime boundaries and existing
owners' work. User installation belongs in the
[user documentation](https://remakelive.github.io/TikTools-app/en/user/installation.html).

<span id="supported-toolchain-"></span>

## Supported toolchain

- Bun 1.5.0, pinned by `package.json`, and Node.js compatible with the locked
  Vite toolchain.
- Rust 1.100.0 or newer. Native CI uses Rust 1.100.1 and checks MSRV 1.100.0.
- Windows: MSVC Build Tools, WebView2 and native Strawberry Perl for vendored
  OpenSSL. LLVM `lld-link` is optional; the Cargo wrapper discovers it when
  available. MSYS/Cygwin Perl is unsuitable for this MSVC build path.
- Linux desktop development: GTK 3, WebKitGTK 4.1, ALSA, appindicator, libxdo
  and `pkg-config` development packages. Use the current CI dependency list
  and [platform setup](https://remakelive.github.io/TikTools-app/en/developer/setup.html).
- Android/Termux: use the native Android Rust toolchain and the
  [platform guide](https://remakelive.github.io/TikTools-app/en/developer/platforms.html). Desktop WebView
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
TikTools-site `docs/package.json`. Its CLI requires Node.js 22.18 or later.
Keep the three dev-server prebundle dependencies aligned with VizePress until
[workspace resolution](https://github.com/RemakeLive/vizepress/issues/11) is
fixed and [the local smoke check](https://github.com/RemakeLive/TikTools-app/issues/305)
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
widgets, frontend and desktop binary without bundling external plugins.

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

`frontend-lint` includes Vue type checking and package SDK/UI checks.
`bun run ci` also checks the signer revision, universal widget contracts,
native batched-like regression, optional local-browser adapter, sandbox API
verification and production application build. Browser tests use
`bun run test e2e`; follow the [testing guide](https://remakelive.github.io/TikTools-app/en/developer/testing.html)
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

This inspects normal (non-dev) dependency features for both CLI and desktop,
using their production defaults and separately
`--no-default-features --features tls-ring`. The HTTPS fixture then runs the
shared startup/provider code in a fresh process for each provider, with a
temporary loopback server and private trust roots, and rejects an untrusted CA
and a wrong server name. It does not launch the desktop or alter system trust.
Use `--graphs-only` for just the fast graph check, or `--check-apps` to also
type-check both app binary targets in each configuration on the current host.
The latter needs the normal desktop build dependencies and does not establish
native GUI acceptance. For a single opt-in binary check below the ten-minute
diagnostic budget, run `node scripts/ci/verify-tls-providers.mjs --check-app cli ring`
(or choose `desktop` and `default`). It checks only that graph and binary;
run the default command separately for both HTTPS fixtures. The verifier stops
the build process tree on timeout and reports separately if cleanup could not
be confirmed. No extra hosted workflows are required.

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
[RemakeLive/TikTools-site](https://github.com/RemakeLive/TikTools-site).
This repo owns the app, the demo (`src/web/demo/`) and the versioned data
contract the site consumes (`api/v1/`).

- Articles, locales, theme and site checks: TikTools-site `docs/`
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
  `api/v1/` into TikTools-site `docs/contracts/`.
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
old snapshot. GitHub concurrency groups do not serialize writers running
in different repositories. `RELEASE_REPO` selects the actual target,
including when a fork builds for the canonical repository. Each owner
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
[release engineering guide](https://remakelive.github.io/TikTools-app/en/developer/releases.html):

- Keep historical tags and published assets immutable. Produce and verify
  checksums before exposing a release. New source tags carry the exact
  [web SDK archives](vendor/tiktools-plugin-sdk/README.md) referenced by their
  Bun lockfile; do not substitute archives from a later SDK version.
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

The [exact original contributor guide](https://github.com/RemakeLive/TikTools-site/blob/main/docs/internal/archive/CONTRIBUTING.md)
is retained with its hashes in the [migration map](https://github.com/RemakeLive/TikTools-site/blob/main/docs/migration-map.json).
