# Tests

All black-box tests live here. Tests that need private internals stay next to
the code they exercise (Rust `#[cfg(test)]` modules inside `crates/*/src/`,
`tiktools-cli` binary modules, and feature-gated SDK internals).

## Layout

```text
tests/
  rust/<crate>/<module>.rs   # Cargo [[test]] targets (path="../../tests/rust/...")
  unit/web/...               # Vitest (happy-dom), migrated from src/web
  unit/web/entities/ranking/...           # Host ranking adapter. OBS runtime tests live in plugins-example-tiktools.
  unit/demo|automation|plugin-ui|shared|pairing/...  # Vitest, converted from bun:test
  bun/scripts|packages/  # `bun test` suites needing Bun-only APIs
  site/                      # moved to RemakeLive/remakelive-studio-site (Playwright site specs)
  backend-e2e/               # local RemakeBackend and pinned Manager
  e2e/                       # Playwright e2e specs (playwright.config.ts)
  fixtures/ helpers/         # shared spec helpers
```

The root `vite.config.ts` builds the application and
`src/web/demo/vite.config.ts` builds the public demo.
Vitest shares a single `vitest.config.ts` across frontend units.
Playwright configuration files at the root select independent browser suites.
Run `bun run e2e:backend` for the [local Manager and RemakeBackend checks](../manual/manager.md#automated-backend-checks).

Use the domain aliases in `tsconfig.json` for imports that would traverse
four or more parent directories. `@tests` locates test helpers and fixtures;
`@repo` locates other repository modules. For filesystem paths in Node or Bun
tests, import `repositoryPath` from `@tests/shared/repository-path.ts` so paths
remain relative to the repository when the test changes working directory.

Decision rule for Rust: a test module moves to `tests/rust/<crate>/` only when
it uses the crate's public API. Anything touching private fields/functions (or
`pub(crate)` helpers) stays in `src/`. `tiktools-cli` is a binary-only crate,
so its in-src tests cannot move at all.

The extracted plugin runtime (loader, package, registry and installer) owns
its crate tests in [tiktools-plugin-runtime](https://github.com/RemakeLive/remakelive-studio-plugin-runtime).
The independent [plugin SDK](https://github.com/RemakeLive/remakelive-studio-plugin-sdk)
owns Rust SDK and TypeScript SDK/UI package tests, while
[tiktools-toolchain](https://github.com/RemakeLive/remakelive-studio-toolchain) owns
compiler, devkit and widget template coverage. App-specific integration and
host UI behavior remain covered in this repository.

## LIVE processor upgrades

By default, `historical_live_processor_upgrade` creates two test packages and
a temporary signing key. It verifies that an installed processor with only a
retired V1 subscription receives no messages. After upgrading to `live.chat`,
each processor receives exactly one call per message from either provider.
Reinstalling the older version leaves its original subscriptions intact and
the processor unavailable again.
The built-in pair exercises signature verification with a synthetic publisher.

To check two original release packages for your platform,
verify their published SHA-256 checksums first. Choose two versions of the
same process plugin with unchanged processor IDs. Put the version with the
retired V1 chat subscription first. The test reviews both files before
installing either, then uses the reviewed copies with the real installer and
dispatcher in a temporary host. A recording runtime replaces the packaged
executables.

For signed releases, set `TIKTOOLS_CHAT_PUBLISHER_KEYS` to a public
`tiktools_plugin_package::KeysDocument` JSON file obtained through an
independent trusted channel. Use version 1 with exactly one `publisher` key,
including its `keyId`, `algorithm` (`ed25519`), `publicKey`, `publisher` and
applicable package scopes. Keep validity and revocation restrictions intact.
Never supply private keys, derive trust from either package or re-sign releases.
Both versions must verify with this key and publisher. A missing or invalid
signature fails the check. For two unsigned archives, leave the variable unset.

```sh
# Omit the first assignment for an unsigned pair
TIKTOOLS_CHAT_PUBLISHER_KEYS=/absolute/path/to/publisher-keys.json \
TIKTOOLS_LEGACY_CHAT_PLUGIN=/absolute/path/to/old.plugin \
TIKTOOLS_LIVE_CHAT_PLUGIN=/absolute/path/to/new.plugin \
bun scripts/task.ts rust test --locked -p tiktools-core --lib --features provider-runtime,plugin-install historical_live_processor_upgrade
```

## Running

```sh
bun run test                  # fast gate: bun units + Vitest
bun run test <area> [filter]  # targeted: web|bun|rust|e2e ...
bun run test rust <crate> [filter] [--features <list>]
bun scripts/task.ts rust-test-sharded   # full Rust suite via the local sharded runner
bun run lint                  # project frontend lint, Vize typecheck, Rust fmt and clippy
bun scripts/task.ts frontend-typecheck:vize # native TypeScript 7.1 and Vue mapper
bun run check:remake-ui        # Remake UI type and resource fixtures
# Documentation/site browser suite lives in RemakeLive/remakelive-studio-site (tests/site/).
bun x --no-install playwright test tests/e2e/native-entry.spec.ts  # built-app mode only
```

Screenshot baselines use the diagnostics-enabled production build, including
in local runs. The default development suite covers the development inspector.

```sh
VITE_TIKTOOLS_DIAGNOSTICS=1 bun scripts/task.ts frontend-build --outDir "$PWD/playwright/.cache/e2e-web"
TIKTOOLS_E2E_BUILT_APP=1 bun x --no-install playwright test tests/e2e/screenshots.spec.ts
```

For visual review, dispatch **CI** with the **frontend** or **full** suite and
enable **visual_evidence**. The shard running the SonicBoom connection test
links three Linux Chromium PNGs in its summary for three days. The test uses
synthetic data and attempts another capture on failure. To reproduce locally,
set `TIKTOOLS_VISUAL_EVIDENCE=1` alongside the built-app flag above and inspect
`test-results/connection-flow/` before the next Playwright run.

The required Linux CI uses `forge test --fast` and runs doctests separately.
For local platforms without Forge, the sharded runner keeps each shard in a
separate process and uses serial test threads for targets with process-global
state. Unit tests that leave `TIKTOOLS_HOME` unset use a per-process temp dir,
never the real data root.

The provider export integration test runs separately after the parallel Bun suite. It fetches the pinned provider and checks the exported lockfile with Cargo metadata. Its 30-second deadline accounts for network latency (#431).

### Ubuntu Xorg installer smoke

Run `bash tests/shell/xorg-deb.sh /path/to/tiktools.deb` with a trusted local
amd64 build and Docker. The image build downloads Ubuntu packages. The test
then runs offline in its own container with Xorg 21, a dummy video driver,
Openbox, XSettings, Xft resources and an Xcursor theme. It checks three
independent starts as a regular user, including frontend readiness and window
visibility. The host display and home are never mounted. This covers dynamic
dependencies and shared X11 startup, including the cursor/Xrm path from #517.
A physical display with GPU drivers can still differ.

CI runs the same check against the newly built binary and frontend with
`bash tests/shell/xorg-deb.sh /path/to/tiktools-desktop dist/web`. The
container has an isolated X server and no network at runtime.

### X11 realize probe (#517)

Run `bash tests/shell/x11-realize-probe.sh` to use a private Xvfb server, or
`bash tests/shell/x11-realize-probe.sh --xorg` to use a private Xorg server with
the dummy video driver. The script builds `gtk_x11_realize_probe`, merges
Xcursor/Xft resources, starts XSETTINGS when available, and realizes a GTK
window from inside a Winit X11 event loop. The desktop's existing display is
left untouched. A pass prints `X11_REALIZE_PROBE_OK`. This is the minimal
dual-toolkit path that segfaulted before `XInitThreads` ran ahead of GTK.

### Shared X11 desktop

From a running desktop with X11, xdotool, xprop, xdpyinfo and D-Bus, run
`bash tests/shell/shared-x11.sh /path/to/remakelive-studio/tiktools-desktop`. Three
windows open in sequence. Each launch uses a new profile and a private bus.
The check verifies a visible window for the launched PID after frontend
readiness. Record the session type and display driver separately. A nested
server or XWayland run does not establish physical Xorg behavior.

### Linux WebKitGTK controls

After `bun scripts/task.ts frontend-build`, run `python3 tests/shell/webkit-controls.py`
from the repository root with Python GObject bindings, GTK 3, WebKit2 4.1,
Xvfb, xauth and xdotool installed. The launcher creates its own display and
temporary home. It drives the production web bundle with the shared fictional
host, checks keyboard and label navigation in Rankings and toggles a dummy
secret. It prints the WebKit version, commit and assertion names. These tests
do not install a desktop package or use a real account.

### Linux desktop controls with native IPC

Stage a Linux portable package with a current debug desktop binary
(`RELEASE_BINARY=target/debug/tiktools-desktop`) and production frontend
using `scripts/release/package-release.ts`. Run
`python3 tests/shell/desktop-controls.py` with GTK, WebKitGTK, PyGObject,
AT-SPI 2, dbus-run-session, Xvfb and xdotool installed. The script launches
its own display, session bus and empty home. It serves the staged web assets
on loopback to open the intentionally hidden Rankings route through the debug
URL option. It uses the actual native IPC host, OS keyboard and accessibility
tree. Release binaries reject this URL override. Separately smoke the default
entry point of published packages without an override.

The manual native suite in CI also stages the production frontend next to
the Windows release executable and drives its WebView2 using native keyboard input in a
temporary profile. The probe checks label focus, Tab order and disclosure
keyboard behavior. It logs the commit, executable digest and browser version.
Run this only on an isolated Windows runner. The temporary loopback test endpoint
belongs to that test process and is never enabled in distribution builds.

The web browser suite checks the Stage Alerts player as a standalone page and in
a cross-origin iframe with a separate browser context. It exercises a real local
relay, transparency, portrait and landscape sizing, reload and token rotation.
No streaming software is required. Before a live show, test the full private URL
in the target app off air. A WebView must support the player’s JavaScript modules,
fetch and EventSource, retain the URL fragment and allow transparent rendering.
