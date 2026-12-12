import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { FORGE_OUTPUT_ROOT, FORGE_TOOLCHAIN, FORGE_VERSION } from '../../../scripts/lib/forge-compiler.mjs';

const workflow = name => readFileSync(`.github/workflows/${name}.yml`, 'utf8');
const job = (source, name) => source.split(`\n  ${name}:\n`)[1]?.split(/\n  [\w-]+:\n/u)[0];
const ci = workflow('ci');

test('required Linux checks replace the pilot with strict Forge without dropping coverage', () => {
  const rust = job(ci, 'rust');
  assert.ok(rust);
  assert.match(rust, /uses: \.\/\.github\/actions\/forge/u);
  assert.match(rust, /--forge clippy --workspace --all-targets --all-features/u);
  assert.match(rust, /--forge nextest run --workspace --locked/u);
  assert.match(rust, /--forge test --workspace --locked --doc/u);
  assert.match(rust, /--forge test -p tiktools-core .*--features native-tiktok/u);
  assert.match(rust, /--forge test -p tiktools-cli --features local-web --locked/u);
  assert.match(rust, /--forge run .*--bin tiktools -- api verify --sandbox/u);
  assert.doesNotMatch(rust, /continue-on-error|rust-test-sharded|\.\/target\/debug\/tiktools/u);
  assert.doesNotMatch(ci, /forge-pilot|forgePilot/u);
  assert.match(job(ci, 'result'), /needs: \[changes, docs, frontend, rust, msrv, plugin-runtime, desktop\]/u);
});

test('Linux plugin and desktop jobs use Forge without changing Windows builds', () => {
  const plugins = job(ci, 'plugin-runtime');
  assert.match(plugins, /if: runner.os == 'Linux'\s+run: .*--forge nextest run -p tiktools-plugin-loader --locked/u);
  assert.match(plugins, /if: runner.os == 'Windows' && .* != 'true'\s+run: \|\s+.* nextest run -p tiktools-plugin-loader --locked/u);
  assert.match(plugins, /cargo-nextest\$\{\{ runner.os == 'Linux' && '@0\.9\.136'/u);
  const desktop = job(ci, 'desktop');
  assert.match(desktop, /if: runner.os == 'Linux'\s+run: .*--forge build -p tiktools-desktop --locked/u);
  assert.match(desktop, /check-windows-pe\.ts target\/release\/tiktools-desktop\.exe/u);
  assert.doesNotMatch(job(ci, 'msrv'), /--forge|uses: \.\/\.github\/actions\/forge/u);
});

test('CI and manual diagnostics share the same pinned, verified Forge provisioning', () => {
  const action = readFileSync('.github/actions/forge/action.yml', 'utf8');
  assert.ok(action.includes(`artifact=forge-${FORGE_VERSION}-x86_64-unknown-linux-gnu.tar.gz`));
  assert.ok(action.includes(`cargo +${FORGE_TOOLCHAIN} fetch --locked --target x86_64-unknown-linux-gnu`));
  assert.match(action, /[a-f0-9]{64} {2}\$artifact" \| sha256sum --check[\s\S]+tar -xzf/u);
  assert.doesNotMatch(action, /CARGO_NET_OFFLINE:\s*['"]?false/u);
  assert.match(job(workflow('site'), 'forge-compiler'), /uses: \.\/\.github\/actions\/forge/u);
  assert.match(job(ci, 'frontend'), /key: utilitycss-bin-forge-v1-/u);
  assert.match(job(ci, 'frontend'), /name: Check generated utility CSS freshness\s+env:[\s\S]*?TIKTOOLS_CI_FORGE: '1'/u);
  assert.ok(FORGE_OUTPUT_ROOT.endsWith(FORGE_VERSION));
});

test('Ubuntu 22.04 is confined to release packaging with an isolated AppImage smoke', () => {
  for (const name of ['release', 'release-recover']) {
    const source = job(workflow(name), 'build');
    assert.match(source, /ubuntu:22\.04/u);
    assert.match(source, /xvfb-run -a bun .*smoke-appimage\.ts/u);
    assert.doesNotMatch(source, /--forge|rust-test-sharded|\bnextest\b/u);
  }
  for (const name of ['ci', 'site', 'codeql', 'feed']) {
    assert.doesNotMatch(workflow(name), /ubuntu:22\.04/u);
  }
  assert.match(workflow('codeql'), /build-mode: none/u);
});
