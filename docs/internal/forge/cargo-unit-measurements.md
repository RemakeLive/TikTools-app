# Cargo unit overlap and matched timing protocol

Refs [#232](https://github.com/RemakeLive/TikTools-app/issues/232),
[#234](https://github.com/RemakeLive/TikTools-app/issues/234) and
[PR #242](https://github.com/RemakeLive/TikTools-app/pull/242).
This local diagnostic adds no CI jobs. Use
[the saved-log observer](workflows.md#compare-existing-rust-and-msrv-jobs-locally)
for hosted step timings and cache conditions.

## Ask Cargo which work can even be shared

Use one immutable source checkout, compiler and environment for all graphs.
The optional [Cargo unit graph](https://doc.rust-lang.org/cargo/reference/unstable.html#unit-graph)
prints a plan without compiling or running tests. Use an already-installed
nightly with dependencies in the local Cargo cache. This does not change the
stable/MSRV compiler in CI. Keep snapshots private: they contain local paths.

```bash
set -euo pipefail
graphs=$(mktemp -d)
export CARGO_INCREMENTAL=0 CARGO_PROFILE_DEV_DEBUG=1 CARGO_PROFILE_TEST_DEBUG=1
cargo +nightly -V
rustc +nightly -Vv
git rev-parse HEAD
sha256sum Cargo.lock

plan() {
  local name=$1
  shift
  timeout 20s cargo +nightly -Z unstable-options "$@" --locked --offline --unit-graph > "$graphs/$name.json"
}

plan workspace test --workspace --no-run
plan native test -p tiktools-core --features native-tiktok --lib --no-run
plan local-web test -p tiktools-cli --features local-web --no-run
plan cli build -p tiktools-cli
plan cli-candidate build -p tiktools-cli --profile test
plan workspace-check check --workspace
plan workspace-check-candidate check --workspace --profile test
plan client-cli-test test -p tiktools-client -p tiktools-cli --no-run

compare() {
  local requested=$1
  shift
  local earlier=()
  for name in "$@"; do earlier+=("$graphs/$name.json"); done
  node docs/internal/forge/compare-cargo-units.mjs "$graphs/$requested.json" "${earlier[@]}"
}

compare cli workspace native local-web
compare cli-candidate workspace native local-web
compare client-cli-test workspace-check
compare client-cli-test workspace-check-candidate
node --test docs/internal/forge/compare-cargo-units.test.mjs
```

The script compares package ID, unit target, platform, mode, resolved features,
profile settings and recursive dependency signatures. Cargo's
[profile hash excludes the profile name](https://github.com/rust-lang/cargo/blob/29c5daa1a/src/workspace/profiles.rs#L716-L768):
the name alone must not make a `dev` unit different from a `test` unit. Keep
the same output directory and environment; this comparison is **not Cargo's
actual fingerprint**. The JSON does not prove freshness, compiler flags
outside the plan, build-script output, restoration success, or any duration.
A native test root is not the same thing as every test case passing.
The workspace `cargo test` graph is an approximation of nextest's
build and the separately executed doctests, not evidence of either execution.

### Snapshot, not a speedup claim

Source `66119e8f225b693cd833c4fec1bf24079a9664de`; lockfile SHA-256
`335a001a2f3340aff6171c14228c9c96cbb88e4bd3f94f1e2e3330d427021fa8`;
Linux x86_64 with Cargo nightly `29c5daa1a`. Simulate commands from the
stable and minimum-Rust lanes on the same planning compiler.

| Requested plan | Earlier plans | Units | Same structure | Matching roots |
| --- | --- | ---: | ---: | ---: |
| Native TikTok test | Workspace test | 456 | 314 | 0 / 1 |
| Local-web tests | Workspace and native tests | 343 | 220 | 0 / 5 |
| Default CLI, dev profile | Workspace, native, and local-web tests | 325 | 256 | 0 / 1 |
| Default CLI, test profile (#242) | Same as above | 325 | 279 | 0 / 1 |
| Focused client/CLI tests | Workspace check | 345 | 97 | 0 / 12 |
| Focused client/CLI tests | Workspace check using test profile | 345 | 96 | 0 / 12 |

- **#232:** #242 creates 23 additional structurally matching units in this
  plan, including six custom-build runs. The CLI executable still has a
  different dependency graph. Its four test-profile native dependency
  overrides can make stand-alone cold builds more expensive. The
  [#242 timings](https://github.com/RemakeLive/TikTools-app/pull/242) did not
  control for revision or prior target contents, so keep it out of the default
  workflow pending a matched trial.
- **#234:** the 97 structural matches comprise 76 build units and 21
  custom-build runs. None are test or doctest roots. Check emits metadata
  without final code generation; the focused tests still need executables.
  Changing the workspace check profile makes the overlap slightly worse in
  this plan, so don't use that variant as a default optimization. Min-Rust
  remains 1.100.0. There is no claimed speedup or minimum-version execution
  evidence from a nightly plan.

## Measure a candidate manually, with a hard budget

Use the same checkout path, locked source, machine/runner image, Rust version,
job count, linker, compiler-wrapper and build inputs as the baseline. Keep
cache archive identity and restore time in a separate field; don't compare
warm to cold. A local clone of the same prepared target tree for both
variants is a warm sample only when both paths and Cargo's build inputs match;
inspect Cargo artifact JSON for the `fresh` field rather than assuming.
For a cold target, use an empty build output directory for each variant and the
same pre-fetched dependency sources. Don't clear the user's Cargo cache.
Run sequentially on a quiet host; alternate baseline/candidate order across
at least three pairs per cold/warm condition.

Starting from an identical configured target directory, the isolated #242
probe changes only the build profile. Run either variant once, resetting the
sample directory appropriately, and capture stdout/stderr of each execution
in a distinct scratch log:

```bash
# A/B diagnostics are optional; never use these commands to replace CI steps.
# Set SAMPLE_TARGET to a disposable full path that doesn't contain live state.
export CARGO_TARGET_DIR="${SAMPLE_TARGET:?set a disposable target directory}"
export CARGO_BUILD_JOBS=1
export CARGO_INCREMENTAL=0 CARGO_PROFILE_DEV_DEBUG=1 CARGO_PROFILE_TEST_DEBUG=1
export TIKTOOLS_KACHE=0
run_cli_sample() {
  local TIMEFORMAT='sample wall seconds: %R'
  time timeout --kill-after=5s 595s bash -c '
    set -euo pipefail
    node scripts/build/cargo-with-linker.mjs +1.100.1 build -p tiktools-cli       --locked --offline --timings --message-format=json "$@"
    "$CARGO_TARGET_DIR/debug/tiktools" api verify --sandbox
  ' sample "$@"
}
# Baseline: run_cli_sample
# Candidate: run_cli_sample --profile test
```

Retain the Cargo timings report from each arm before running another. Count
built and fresh units, record Cargo build time, time through sandbox success,
and whole lane time separately. A timeout or nonzero exit isn't a performance
sample. A local isolated arm is not the full hosted lane; add lane/job
evidence from normal runs before adopting a workflow change. If a complete
sample won't fit inside ten minutes, keep that measurement pending rather
than extending the budget or substituting a smaller gate.

If future measurements justify a CI edit, keep the native TikTok named
150-like regression (list plus execution), local-web feature suite, default
CLI sandbox, workspace default tests, doctests and all-features Clippy.
Keep the entire workspace check and focused client/CLI tests on 1.100.0.
Don't replace the defaults with a single all-features run; compare the
real test inventories and failure outcomes at the same SHA and features.
Accept only a repeatable median feedback win without a material cold
regression. No matching measurements exist yet.
