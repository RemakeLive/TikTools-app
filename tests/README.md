# Tests

All black-box tests live here. Tests that need private internals stay next to
the code they exercise (Rust `#[cfg(test)]` modules inside `crates/*/src/`,
`tiktools-cli` binary modules, and feature-gated SDK internals).

## Layout

```text
tests/
  rust/<crate>/<module>.rs   # Cargo [[test]] targets (path="../../tests/rust/...")
  unit/web/...               # Vitest (happy-dom), migrated from src/web
  unit/widgets/...           # Vitest (same vitest.config.ts as unit/web)
  unit/demo|automation|plugin-ui|shared|pairing/...  # Vitest, converted from bun:test
  bun/scripts|packages|widgets/  # `bun test` suites needing Bun-only APIs
  site/                      # Playwright site specs (playwright.site.config.ts)
  e2e/                       # Playwright e2e specs (playwright.config.ts)
  fixtures/ helpers/         # shared spec helpers
```

Decision rule for Rust: a test module moves to `tests/rust/<crate>/` only when
it uses the crate's public API. Anything touching private fields/functions (or
`pub(crate)` helpers) stays in `src/`. `tiktools-cli` is a binary-only crate,
so its in-src tests cannot move at all.

The extracted plugin runtime (loader, package, registry and installer) owns
its crate tests in [tiktools-plugin-runtime](https://github.com/RemakeLive/tiktools-plugin-runtime).
The independent [plugin SDK](https://github.com/RemakeLive/tiktools-plugin-sdk)
owns Rust SDK and TypeScript SDK/UI package tests, while
[tiktools-toolchain](https://github.com/RemakeLive/tiktools-toolchain) owns
compiler, devkit and widget template coverage. App-specific integration and
host UI behavior remain covered in this repository.

## Running

```sh
bun run test                  # fast gate: bun units + Vitest
bun run test <area> [filter]  # targeted: web|bun|rust|e2e ...
bun run test rust <crate> [filter] [--features <list>]
bun scripts/task.ts rust-test-sharded   # full Rust suite via the local sharded runner
bun run lint                  # eslint over src + tests/unit + tests/bun
bun scripts/task.ts docs check
TIKTOOLS_SITE_PORT=4176 bun x --no-install playwright test --config playwright.site.config.ts
```

The required Linux CI uses `forge test --fast` and runs doctests separately.
For local platforms without Forge, the sharded runner keeps each shard in a
separate process and uses serial test threads for targets with process-global
state. Unit tests that leave `TIKTOOLS_HOME` unset use a per-process temp dir,
never the real data root.
