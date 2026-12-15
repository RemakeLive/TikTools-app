import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { FORGE_OUTPUT_ROOT, FORGE_TOOLCHAIN, FORGE_VERSION } from '../../../scripts/lib/forge-compiler.mjs';

const workflow = name => readFileSync(`.github/workflows/${name}.yml`, 'utf8');
const job = (source, name) => source.split(`\n  ${name}:\n`)[1]?.split(/\n  [\w-]+:\n/u)[0];
const ci = workflow('ci');

test('required Linux checks keep strict Forge and existing coverage', () => {
  const rust = job(ci, 'rust');
  const lint = job(ci, 'rust-lint');
  const variants = job(ci, 'rust-variants');
  for (const lane of [lint, rust, variants]) {
    assert.match(lane, /if: needs.changes.outputs.rust == 'true'/u);
    assert.match(lane, /timeout-minutes: 10/u);
    assert.match(lane, /TIKTOOLS_FORGE_BUILD_JOBS: '3'/u);
    assert.match(lane, /uses: \.\/\.github\/actions\/rust-forge-ci/u);
    assert.doesNotMatch(lane, /continue-on-error/u);
  }
  const setup = readFileSync('.github/actions/rust-forge-ci/action.yml', 'utf8');
  assert.match(setup, /actions\/cache\/restore@/u);
  assert.match(setup, /if: inputs.validation-tool == 'lint' && steps.cargo-inputs.outputs.cache-hit != 'true'/u);
  assert.doesNotMatch(setup, /^[ ]+target\s*$/mu);
  assert.match(lint, /--forge clippy --workspace --all-targets --all-features/u);
  assert.doesNotMatch(rust, /clippy|--exclude/u);
  assert.match(rust, /--forge nextest run --workspace --locked --no-tests fail/u);
  assert.match(variants, /--forge test --workspace --locked --doc/u);
  assert.match(variants, /--forge test -p tiktools-core .*--features provider-runtime/u);
  assert.match(variants, /--forge test -p tiktools-cli --features local-web --locked/u);
  assert.match(variants, /--forge run .*--bin tiktools -- api verify --sandbox/u);
  assert.doesNotMatch(rust, /continue-on-error|rust-test-sharded|\.\/target\/debug\/tiktools/u);
  assert.match(job(ci, 'result'), /needs: \[changes, docs, frontend, rust-lint, rust, rust-variants, msrv, plugin-runtime, live-provider, desktop\]/u);
});

test('standalone provider validation builds the exported workspace on Linux and Windows', () => {
  const provider = job(ci, 'live-provider');
  assert.match(provider, /if: needs.changes.outputs.providerRuntime == 'true'/u);
  assert.match(provider, /os: \[ubuntu-24\.04, windows-latest\]/u);
  assert.match(provider, /run: cargo fmt --manifest-path providers\/tiktok\/Cargo.toml -- --check/u);
  assert.match(provider, /bun scripts\/export-tiktok-provider.ts "\$RUNNER_TEMP\/tiktools-provider-source"/u);
  assert.match(provider, /cargo-with-linker.mjs test --locked --manifest-path "\$RUNNER_TEMP\/tiktools-provider-source\/Cargo.toml"/u);
  assert.doesNotMatch(provider, /--forge|continue-on-error/u);
});

test('the Linux test runner pilot is opt-in and independent of required CI', () => {
  const pilot = job(ci, 'forge-pilot');
  assert.match(pilot, /if: github.event_name == 'workflow_dispatch' && inputs.suite == 'forge-pilot'/u);
  assert.match(pilot, /runs-on: ubuntu-24\.04\s+timeout-minutes: 10/u);
  assert.match(pilot, /validation-tool: cargo/u);
  assert.match(pilot, /scripts\/forge-pilot\.sh cold/u);
  assert.match(pilot, /if: inputs.forge_warm\s+shell: bash\s+run: bash scripts\/forge-pilot\.sh warm/u);
  const runner = readFileSync('scripts/forge-pilot.sh', 'utf8');
  assert.match(runner, /--forge test --fast --workspace --locked/u);
  assert.match(runner, /verify-forge-pilot\.py/u);
  assert.doesNotMatch(pilot, /\s+needs:|continue-on-error|cargo-nextest|--forge nextest/u);
  assert.match(job(ci, 'changes'), /inputs.suite != 'forge-pilot'/u);
  assert.match(ci, /group: >-\s+ci-[\s\S]*?github\.run_id \}\}.*'-forge-pilot' \|\| ''/u);
  assert.doesNotMatch(job(ci, 'result').match(/needs:.*$/mu)[0], /forge-pilot/u);
});

test('only the Rust variants lane opts into headless prerequisites', () => {
  assert.match(job(ci, 'rust-variants'), /validation-tool: cargo\s+environment: headless/u);
  for (const name of ['rust-lint', 'rust']) {
    assert.doesNotMatch(job(ci, name), /environment: headless/u);
  }
  const setup = readFileSync('.github/actions/rust-forge-ci/action.yml', 'utf8');
  assert.match(setup, /environment:\s+description: .*\s+default: full/u);
  assert.match(setup, /if: inputs.environment == 'headless'[\s\S]*?pkg-config --exists dbus-1/u);
  for (const name of ['linux-deps', 'bun-ci', 'web-assets']) {
    assert.ok(setup.includes(`uses: ./.github/actions/${name}\n      if: inputs.environment == 'full'`));
  }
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
  assert.match(action, /CARGO_NET_GIT_FETCH_WITH_CLI: 'true'\s+run: cargo \+[\d.]+ fetch --locked/u);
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

test('MSRV separates dependency fallback from exact native artifacts', () => {
  const msrv = job(ci, 'msrv');
  const steps = Object.fromEntries(msrv.split(/\n      - name: /).slice(1).map((entry) => {
    const [name, ...body] = entry.split('\n');
    return [name, body.join('\n')];
  }));
  const deps = steps['Restore MSRV Cargo dependencies'];
  assert.match(deps, /uses: actions\/cache\/restore@/u);
  assert.match(deps, /~\/\.cargo\/registry[\s\S]*~\/\.cargo\/git/u);
  assert.match(deps, /restore-keys:/u);
  assert.doesNotMatch(deps, /^\s+target\s*$/mu);
  assert.match(readFileSync('.github/actions/rust-forge-ci/action.yml', 'utf8'),
    /key: cargo-inputs-linux-v1-/u);
  const fingerprint = steps['Fingerprint MSRV build inputs'];
  assert.match(fingerprint, /timeout-minutes: 1/u);
  assert.match(fingerprint, /continue-on-error: true/u);
  const target = steps['Restore exact MSRV build output'];
  assert.match(target, /id: msrv-target/u);
  assert.match(target, /uses: actions\/cache\/restore@/u);
  assert.match(target, /if: steps\.msrv-inputs\.outcome == 'success' && steps\.msrv-inputs\.outputs\.target-key != ''/u);
  assert.match(target, /path: target\n +key: \$\{\{ steps\.msrv-inputs\.outputs\.target-key \}\}/u);
  assert.doesNotMatch(target, /restore-keys:/u);
  assert.match(steps['Check workspace on MSRV'], /MSRV_TOOLCHAIN \}\} check --workspace --locked/u);
  assert.match(steps['Test client and CLI on MSRV'], /MSRV_TOOLCHAIN \}\} test -p tiktools-client -p tiktools-cli --locked/u);
  const save = steps['Save exact MSRV build output'];
  assert.match(save, /github\.event_name == 'push' && github\.ref == 'refs\/heads\/remake'/u);
  assert.match(save, /steps\.msrv-inputs\.outcome == 'success' && steps\.msrv-inputs\.outputs\.target-key != ''/u);
  assert.match(save, /steps\.msrv-target\.outputs\.cache-hit != 'true'/u);
  assert.match(save, /uses: actions\/cache\/save@/u);
  assert.match(save, /path: target\n +key: \$\{\{ steps\.msrv-inputs\.outputs\.target-key \}\}/u);
  assert.ok(msrv.indexOf('Test client and CLI on MSRV') < msrv.indexOf('Save exact MSRV build output'));
});

test('MSRV fingerprint is stable and rejects a different build input', { skip: process.platform !== 'linux' }, (t) => {
  const source = job(ci, 'msrv').split('      - name: Fingerprint MSRV build inputs\n')[1]
    .split('\n      - name:')[0].split('        run: |\n')[1]
    .split('\n').map((line) => line.slice(10)).join('\n');
  const tmp = mkdtempSync(join(tmpdir(), 'msrv-fingerprint-'));
  t.after(() => rmSync(tmp, { recursive: true, force: true }));
  const environment = {
    ...process.env, FAIL_PROBE: '',
    GITHUB_OUTPUT: join(tmp, 'output'), GITHUB_WORKSPACE: '/runner/tiktools',
    ImageOS: 'ubuntu24', ImageVersion: '20261213.1', RUNNER_ARCH: 'X64',
    MSRV_TOOLCHAIN: '1.100.0', TREE: 'base', COMPILER: '1.100.0',
    INSTALLED: 'lib-a=1:amd64;lib-b=2:all',
  };
  const preamble = [
    'git() { test "$FAIL_PROBE" != git || return 9; test "$*" = "rev-parse --verify HEAD^{tree}" && printf "%s\\n" "$TREE"; }',
    'rustc() { test "$FAIL_PROBE" != rustc || return 9; test "$*" = "+$MSRV_TOOLCHAIN -vV" && printf "%s\\n" "$COMPILER"; }',
    'dpkg-query() { test "$FAIL_PROBE" != dpkg || return 9; printf "%s\\n" "$INSTALLED" | tr ";" "\\n"; }',
    'sha256sum() { test "$FAIL_PROBE" != digest || return 9; command sha256sum; }',
  ].join('\n');
  const key = (overrides = {}) => {
    const env = { ...environment, ...overrides };
    rmSync(env.GITHUB_OUTPUT, { force: true });
    const result = spawnSync('bash', ['-c', `${preamble}\n${source}`], { env, encoding: 'utf8', timeout: 5000 });
    assert.equal(result.status, 0, result.stderr);
    if (!env.ImageOS || !env.ImageVersion || env.FAIL_PROBE) {
      assert.throws(() => readFileSync(env.GITHUB_OUTPUT, 'utf8'), { code: 'ENOENT' });
      assert.match(result.stdout, env.FAIL_PROBE ? /fingerprint failed/u : /No hosted image version/u);
      return '';
    }
    return readFileSync(env.GITHUB_OUTPUT, 'utf8').trim();
  };
  const baseline = key();
  assert.match(baseline, /^target-key=cargo-msrv-target-v1-X64-[0-9a-f]{64}$/u);
  assert.equal(key({ INSTALLED: 'lib-b=2:all;lib-a=1:amd64' }), baseline);
  for (const changed of [
    { TREE: 'changed-tree' }, { COMPILER: '1.100.1' },
    { INSTALLED: 'lib-a=2:amd64;lib-b=2:all' },
    { ImageVersion: '20261213.2' }, { GITHUB_WORKSPACE: '/runner/another-checkout' },
  ]) assert.notEqual(key(changed), baseline);
  assert.equal(key({ ImageVersion: '' }), '');
  for (const FAIL_PROBE of ['git', 'rustc', 'dpkg', 'digest']) assert.equal(key({ FAIL_PROBE }), '', FAIL_PROBE);
});
