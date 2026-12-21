# Forge Rust compiler in Linux CI

[0xtlt/forge](https://github.com/0xtlt/forge) is a Rust code-generation backend.
It is separate from this repository's CI maintenance initiative (formerly called Forge)
([#159](https://github.com/RemakeLive/TikTools-app/issues/159),
[#161](https://github.com/RemakeLive/TikTools-app/issues/161)).

## Run it locally

The opt-in route supports Linux x86-64 with glibc. It requires the official
[Forge v0.2.3 archive](https://github.com/0xtlt/forge/releases/tag/v0.2.3),
the exact Rust `1.100.1` toolchain, and GNU `timeout`. Follow upstream's
[release verification guide](https://github.com/0xtlt/forge/blob/v0.2.3/SECURITY.md)
before extracting the Linux x86-64 archive. The launcher independently checks
the compiler and backend payload hashes. No script installs Forge globally.

Set `TIKTOOLS_FORGE_DIST` to the **absolute path** of the extracted distribution
root (containing `bin/forge` and `backend/librustc_codegen_forge.so`):

```bash
export TIKTOOLS_FORGE_DIST=/absolute/path/to/verified/forge
bun scripts/task.ts rust-forge test --locked -p tiktools-aggregation
bun scripts/task.ts rust-forge build --locked -p tiktools-cli
bun scripts/task.ts rust-forge run --locked -p tiktools-cli --bin tiktools -- --version
bun scripts/task.ts rust-forge check --locked --workspace
```

Use `build` or `test --workspace` for workspace-wide native experiments, or
narrow to one package, feature configuration or test. Each command stops at ten minutes rather than retrying with LLVM. Install any
native dependencies and build the frontend assets required by the selected crate
first. `check` and `clippy` exercise the frontend but do not prove
target machine-code generation.

Use the built-in per-case runner for parallel suites:

```bash
bun scripts/task.ts rust-forge test --fast --locked -p tiktools-aggregation
```

Doctests can be selected separately with
`rust-forge test --doc`. Build-only flags and test filters keep their usual
meaning; a filtered run does not prove unselected tests ran. Local Cargo/Forge
compilation defaults to one job. Only opt in to
`TIKTOOLS_FORGE_BUILD_JOBS=2` or `3` when memory allows. This controls
Cargo build concurrency, not how many tests the Forge runner executes in parallel.

Strict mode rejects LLVM fallback for **target** code. Forge v0.2.3 enables
host proc macros by default on supported Linux hosts. The standard library,
build scripts and host-side fallback can still use LLVM. The
worktree's `.tiktools-forge/v0.2.3/` keeps outputs apart from normal Cargo
and release paths. Local runs disable the Forge store by default. Set
`TIKTOOLS_FORGE_STORE=1` to reuse the same store across build, test, run, check
and Clippy commands. The Linux CI job enables it once for every Forge command.
Native-object caching remains disabled. Use a
fresh worktree for a cold measurement. Forge is offline and the adapter does
not insert a Cargo online override. On a cold machine, run
`cargo +1.100.1 fetch --locked --target x86_64-unknown-linux-gnu` separately
where your Cargo network policy permits it. Hosted checks prefetch explicitly
before the offline build, with `CARGO_NET_GIT_FETCH_WITH_CLI=true`: in a cold
Linux container the git CLI fetched the workspace in 71–77 s against
115–327 s for libgit2, dominated by the vize and oxc git dependencies (#255).

Use the usual `bun scripts/task.ts rust …` to run ordinary Cargo deliberately.
Local development and release paths still use their own build outputs;
`bun run tiktools` does not pick up an artifact from the Forge output tree.

## GitHub Actions

Use the existing **Documentation and demo** workflow's **Run workflow** form
with `mode=forge` and select `forge_case=aggregation` (16 tests) or
`forge_case=cli` (debug CLI build and version smoke only). Leave publishing off.
Forge mode starts one job with `timeout-minutes: 10`, including provisioning;
it never builds or deploys the site, substitutes for regular merge checks, or
starts additional automatic checks. Combining it with publishing is an error.
The regular site mode remains the default, including for release dispatches.
The [hosted aggregation run](https://github.com/RemakeLive/TikTools-app/actions/runs/49009227871)
passed 16 tests in 1m18s of command time with both site jobs skipped.

The required Linux x86-64 CI job uses one runner, Cargo output tree and Forge
store for workspace tests, doctests, generated contracts, Clippy, the optional
local-web feature, the CLI sandbox and native desktop linking. The selector
chooses the applicable checks and Rust packages for each change. The job has a
20-minute limit, three Cargo build jobs and no debug tables. Each individual
Forge command retains its ten-minute limit. The JUnit gate rejects empty runs,
duplicate cases and missing required app integration coverage. There is no
second automatic aggregation pilot and no retry with LLVM.

### Compiled-unit cache

Every selected Linux Rust job restores the newest compatible snapshot of
`.tiktools-forge/v0.2.3/home/store`, regardless of the Rust packages selected
or changes to Cargo.lock. Forge matches each unit against its own inputs,
including compiler, profile, flags, features and target. Clippy metadata and
target code generation can share a store while retaining distinct unit identities.
The key prefix pins Forge, Rust, Ubuntu and architecture. Each snapshot uses a
unique run identifier and lockfile hash; the restore prefix follows the newest
compatible snapshot across lockfile changes. This preserves reuse from previous
trusted runs rather than starting a new store for each lockfile.

Trusted successful pushes to `remake` trim the Linux store to a 10 GB budget before
publishing a new cache snapshot. The first full hosted run grew the store
from 460 units (1.89 GB of files) to 1,138 units (9.07 GB of files), so the
budget reflects the measured unified workload. Pull requests
restore and use that snapshot on the runner. The logs record the store status
before and after the job so cache coverage and size can be measured.

GitHub cache snapshots are immutable and can be evicted under the repository
quota or inactivity policy. A longer-lived Forge remote store (such as a
private S3-compatible bucket) is a separate infrastructure decision requiring
a trusted write path, lifecycle configuration and credentials. See the
[pinned Forge CI guide](https://github.com/0xtlt/forge/blob/v0.2.3/docs/ci.md)
and [GitHub cache reference](https://docs.github.com/en/actions/reference/workflows-and-actions/dependency-caching).

The focused `tiktools-aggregation` sequence on Linux x86-64 with Forge
v0.2.3, Rust 1.100.1, one build job and debug tables disabled measured the
previous fast-test-only policy at **31.98 s** and the unified warm store at
**4.92 s**, both with fresh Cargo output and the same pre-populated store.
The initial unified cold pass took 36.45 s. The warm pass restored all 56
units across build, fast tests, check and Clippy, compiled zero additional
units and passed all 17 tests. The doctest command reused the build outputs
within each pass. In the first hosted [unified Linux run](https://github.com/RemakeLive/TikTools-app/actions/runs/50699986615/job/156446516920),
all 2,220 Rust tests passed and the job took 8m00s. The previous [fast-test-only
run](https://github.com/RemakeLive/TikTools-app/actions/runs/50697726392/job/156439609242)
took 10m23s. Both restored the same snapshot and had 458 workspace store hits;
runner variation contributes to the observed difference. The newly generated
units become available across runs after the first trusted save.

- Windows desktop and the conditional WebView2 smoke use the native MSVC
  toolchain with the pinned Forge backend. The MSRV job still checks the
  declared Rust 1.100.0, which cannot load the v0.2.3 backend built for 1.100.1.
  The required Windows job shares `D:\fw-forge-home\store` between its
  Desktop and WebView invocations, with a separate cache lineage pinned to
  the Forge/Rust versions, MSVC architecture and hosted image identity.
  Trusted successful pushes save the cumulative Windows store with the same
  10 GB cap. The Windows dependency cache contains Cargo registry and Git
  inputs only. A restore-only bootstrap can reuse the old combined archive
  until the input-only cache is populated. The independent diagnostic modes
  use their isolated stores to preserve comparable measurements.
- Build scripts, proc macros and the standard library are not Forge target
  codegen. The standalone Node-API and musl compatibility fixtures retain their
  independent build paths. CodeQL uses its supported Rust no-build mode.
- Linux release packaging uses Ubuntu 22.04, Cargo and the bundled linker for
  the compatible binaries ([Forge #1276](https://github.com/0xtlt/forge/issues/1276)).
  The AppImage is verified and started with an isolated profile. No unit or
  workspace suite runs in that container. Existing portable and Debian release
  artifacts can reuse those binaries without recompiling.
- Use `bun scripts/release/package-release.ts --stage-only` and then
  `bun scripts/release/package-installers.ts --appimage-only` with a Linux release tag
  and platform set for an AppImage-only local build. This skips producing the
  portable tarball and Debian installer, but still checks the packaged payload.

## Windows test runner pilot

The **Forge Windows pilot (non-gating)** workflow runs independent stock Cargo
controls for Cloud Sync lock contention and discovery. Tests owned by extracted
dependencies run in their respective repositories; see
[#322](https://github.com/RemakeLive/TikTools-app/issues/322) for Windows CI coverage.
Use `parity` to compare the Windows desktop test inventory and outcomes against
stock Cargo, or run `workspace` and `workspace-llvm` to compare the same Forge
runner with strict Forge codegen and with LLVM as a separate diagnostic.
No strict run retries with LLVM. The pilot does not verify packaged WebView2.

## Manual Linux test runner pilot

Use the **CI** workflow on the branch under evaluation. Select
`suite=forge-pilot` and enable `forge_warm` for a second pass on the same
runner. This runs `forge test --fast` on Linux x86-64 with four concurrent
tests and three build jobs. Both passes share a ten-minute job budget.
The pilot has a separate concurrency group and cannot satisfy `CI checks`.
The separate required workspace job uses Forge and retains the aggregated CI checks status.

Each pass requires a fresh JUnit report. The verifier checks the exact
binary and test name pairs for executed tests and the count of ignored tests.
A duplicate, failure, flaky result or inventory change fails the pilot.
When tests change, update the counts and SHA-256 digests from an independent
reviewed Linux inventory. Hash the sorted UTF-8 lines of `binary<TAB>test<LF>`
for executed cases; record the ignored count separately. The warm pass uses
clean Cargo output directories and must show Forge store hits. Compare the Cargo `Finished` time, runner `Summary`
time and total wall time separately.

## Evidence and promotion gates

On Linux at `fdf93a112`, pinned Rust `1.100.1`, strict Forge `v0.2.0`, cold
independent targets and both build caches disabled, the two matched aggregation
runs took **10.339 / 10.198 s** with Forge vs **11.096 / 11.318 s** with LLVM.
The median wall time was **8.4% lower** in this small workload; all runs passed
16 tests. One separate cold strict CLI build took **183.597 s** and the binary
reported `tiktools 4.7.0`. There is no matched CLI speedup claim or included
production, Windows, MSRV or full-workspace validation. Record toolchain,
features, target, cold/warm state and duration before expanding coverage.

On the no-mold Linux worktree at `b412b5c8f`, strict Forge plus the toolchain's
`rust-lld` successfully built the CLI and desktop, and Nextest reported
**2,590 passed, 17 skipped**. The first cold run reached the local nine-minute
limit compiling; the incremental run finished in 253 seconds total. The prior
hosted Rust job took **13m13s** on
[run 49024297595](https://github.com/RemakeLive/TikTools-app/actions/runs/49024297595),
including a **2m13s** Cargo archive restore. The first strict hosted workspace
run ([49042363845](https://github.com/RemakeLive/TikTools-app/actions/runs/49042363845))
took **20m10s** in the Rust job: Clippy passed, then Nextest hit the ten-minute
limit while compiling with a single Cargo build slot and did not start the
tests. That is the baseline for the parallel jobs, not a passing result. Compare
cache states and use each job's wall time before claiming an improvement.
