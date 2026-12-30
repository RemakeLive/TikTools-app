import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { FORGE_OUTPUT_ROOT, FORGE_TOOLCHAIN, FORGE_VERSION } from '../../../scripts/lib/forge-compiler.mjs';

const workflow = name => readFileSync(`.github/workflows/${name}.yml`, 'utf8');
const job = (source, name) => source.split(`\n  ${name}:\n`)[1]?.split(/\n  [\w-]+:\n/u)[0];
const ci = workflow('ci');

// Validate the host contract, not a single provider's machine-size label.
// Ubuntu 24.04 is intentional: Forge and the apt cache assume Noble.
const nobleRunner = /^(?:ubuntu-24\.04|blacksmith-\d+vcpu-ubuntu-2404)$/u;
const windowsRunner = /^(?:windows-(?:latest|2022|2025)|blacksmith-\d+vcpu-windows-2025)$/u;
const runnerLabel = source => source.match(/^    runs-on: ([^\s]+)\s*$/mu)?.[1] ?? '';

test('runner contracts accept equivalent hosted and act-mapped labels only', () => {
  for (const label of ['ubuntu-24.04', 'blacksmith-4vcpu-ubuntu-2404', 'blacksmith-8vcpu-ubuntu-2404']) {
    assert.match(label, nobleRunner);
  }
  for (const label of ['ubuntu-22.04', 'ubuntu-latest', 'blacksmith-4vcpu-ubuntu-2604', 'windows-latest']) {
    assert.doesNotMatch(label, nobleRunner);
  }
  for (const label of ['windows-latest', 'windows-2022', 'windows-2025', 'blacksmith-4vcpu-windows-2025']) {
    assert.match(label, windowsRunner);
  }
  assert.doesNotMatch('ubuntu-24.04', windowsRunner);
  for (const lane of ['changes', 'docs', 'frontend-checks', 'frontend', 'frontend-report', 'rust', 'forge-pilot', 'tls-providers', 'msrv', 'result']) {
    assert.match(runnerLabel(job(ci, lane)), nobleRunner, lane);
  }
  assert.match(runnerLabel(job(ci, 'desktop')), windowsRunner);
});

test('repository workflows use GitHub-hosted runners to avoid paid runner consumption', () => {
  for (const file of readdirSync('.github/workflows').filter(name => /\.ya?ml$/u.test(name))) {
    const source = readFileSync(join('.github/workflows', file), 'utf8');
    assert.doesNotMatch(source, /blacksmith-\d+vcpu-/iu, file);
  }
});

test('metadata jobs reuse compatible Cargo and fall back to the pinned toolchain', { skip: process.platform !== 'linux' }, (t) => {
  const script = 'scripts/ci/select-metadata-cargo.sh';
  for (const lane of ['changes', 'frontend-checks']) assert.ok(job(ci, lane).includes(script));
  for (const lane of ['rust', 'desktop', 'msrv']) assert.ok(!job(ci, lane).includes(script));
  const directory = mkdtempSync(join(tmpdir(), 'metadata-cargo-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const output = join(directory, 'env');
  const select = (stable, pinned = '') => {
    writeFileSync(output, '');
    const result = spawnSync('bash', ['-c', `
      rustup() {
        case "$1 $2" in
          "run stable") echo "cargo $STABLE (fixture)" ;;
          "run $RUSTUP_TOOLCHAIN") test -n "$PINNED" ;;
          "toolchain install") echo "$*" >> "$GITHUB_ENV" ;;
          *) exit 2 ;;
        esac
      }
      source ${script}
    `], {
      env: {
        ...process.env, GITHUB_ENV: output, RUSTUP_TOOLCHAIN: FORGE_TOOLCHAIN,
        MSRV_TOOLCHAIN: '1.100.0', STABLE: stable, PINNED: pinned,
      },
      encoding: 'utf8',
    });
    assert.equal(result.status, 0, result.stderr);
    return readFileSync(output, 'utf8').trim();
  };
  assert.equal(select('1.101.0', 'installed'), '');
  assert.equal(select('1.100.0'), 'RUSTUP_TOOLCHAIN=stable');
  assert.equal(select('1.101.0'), 'RUSTUP_TOOLCHAIN=stable');
  for (const stale of ['', '1.99.1', 'broken']) {
    assert.equal(select(stale), `toolchain install ${FORGE_TOOLCHAIN} --profile minimal`);
  }
});

test('required Linux checks keep strict Forge and existing coverage', () => {
  const rust = job(ci, 'rust');
  assert.equal(job(ci, 'rust-lint'), undefined);
  assert.equal(job(ci, 'rust-variants'), undefined);
  assert.match(rust, /if: needs.changes.outputs.rust == 'true' \|\| needs.changes.outputs.rustVariants == 'true' \|\| needs.changes.outputs.desktop == 'true'/u);
  assert.match(rust, /timeout-minutes: 20/u);
  assert.match(rust, /TIKTOOLS_FORGE_BUILD_JOBS: '3'/u);
  assert.equal(rust.match(/uses: \.\/\.github\/actions\/rust-forge-ci/gu).length, 1);
  assert.match(rust, /validation-tool: lint/u);
  assert.equal(rust.match(/TIKTOOLS_FORGE_STORE: '1'/gu).length, 1);
  assert.match(rust.split('\n    steps:')[0], /TIKTOOLS_FORGE_STORE: '1'/u);
  assert.doesNotMatch(rust, /continue-on-error/u);
  const setup = readFileSync('.github/actions/rust-forge-ci/action.yml', 'utf8');
  assert.match(setup, /if: inputs.validation-tool == 'lint'\s+shell: bash[\s\S]*?run: bash scripts\/ci\/check-rust-dependencies\.sh/u);
  assert.match(setup, /actions\/cache\/restore@/u);
  assert.match(setup, /if: inputs.validation-tool == 'lint' && steps.cargo-inputs.outputs.cache-hit != 'true'/u);
  assert.doesNotMatch(setup, /^[ ]+target\s*$/mu);
  assert.match(rust, /--forge clippy --workspace --all-targets --all-features/u);
  assert.doesNotMatch(rust, /--exclude/u);
  assert.match(rust, /scripts\/ci\/forge-pilot\.sh ci/u);
  assert.doesNotMatch(rust + setup, /cargo-nextest|--forge nextest/u);
  assert.match(rust, /--forge test "\$\{packages\[@\]\}" --locked --doc/u);
  assert.match(readFileSync('scripts/ci/verify-forge-pilot.py', 'utf8'), /::e2e_batched_likes_trigger_saved_150_goals_without_breaking_old_templates/u);
  assert.match(rust, /Test optional local browser adapter\s+if: needs.changes.outputs.rustVariants == 'true'\s+run: .*--forge test -p tiktools-cli --features local-web --locked/u);
  assert.match(rust, /--forge build -p tiktools-cli --locked --bin tiktools --profile test --features local-web,serde_json\/preserve_order/u);
  const referenceBinary = `${FORGE_OUTPUT_ROOT}/target/debug/tiktools`;
  assert.ok(rust.includes(`${referenceBinary} api verify --sandbox`));
  assert.ok(rust.includes(`bun scripts/build/regenerate-control.ts --binary ${referenceBinary}`));
  assert.match(rust, /if: steps.reference-patch.outputs.available == 'true'/u);
  assert.doesNotMatch(rust, /git (?:push|commit)\b/u);
  assert.doesNotMatch(rust, /continue-on-error|rust-test-sharded|\.\/target\/debug\/tiktools/u);
  assert.match(job(ci, 'result'), /needs: \[changes, docs, frontend-checks, frontend, frontend-report, rust, msrv, desktop\]/u);
});

test('focused Forge doctests keep library targets and skip binary-only selections', { skip: process.platform !== 'linux' }, () => {
  const step = job(ci, 'rust').split('      - name: Test Rust workspace doctests\n')[1]
    .split('\n      - name:')[0].split('        run: |\n')[1];
  const metadata = { packages: [
    { name: 'tiktools-desktop', targets: [{ doctest: false }] },
    { name: 'tiktools-core', targets: [{ doctest: false }, { doctest: true }] },
    { name: 'tiktools-client', targets: [{ doctest: true }] },
  ] };
  const run = crates => spawnSync('bash', ['-eo', 'pipefail', '-c', [
    'cargo() { echo "$METADATA"; }',
    'node() { echo "$*"; }',
    step,
  ].join('\n')], {
    env: { ...process.env, METADATA: JSON.stringify(metadata), TIKTOOLS_CI_RUST_CRATES: crates },
    encoding: 'utf8',
  });
  const desktop = run('tiktools-desktop');
  assert.equal(desktop.status, 0, desktop.stderr);
  assert.doesNotMatch(desktop.stdout, /--forge/u);
  for (const [selection, args] of [
    ['', '--workspace'],
    ['tiktools-desktop,tiktools-core,tiktools-client', '-p tiktools-core -p tiktools-client'],
  ]) {
    const result = run(selection);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout.trim(), `scripts/build/cargo-with-linker.mjs --forge test ${args} --locked --doc -- --test-threads=1`);
  }
  assert.notEqual(run('unknown').status, 0);
});

const storeAction = readFileSync('.github/actions/forge-store/action.yml', 'utf8');
const storeScript = id => storeAction.split(`    - id: ${id}\n`)[1].split('      run: |\n')[1].split(/\n    \S/u)[0];

test('both platforms restore before building and save the same primary key only on remake', () => {
  for (const [lane, build] of [['rust', 'forge-pilot.sh ci'], ['desktop', 'forge-windows-pilot.ps1 -Mode Desktop']]) {
    const source = job(ci, lane);
    const phases = source.split('uses: ./.github/actions/forge-store');
    assert.equal(phases.length, 3);
    assert.match(phases[0], /id: forge-store\s+$/u);
    assert.match(phases[1], /with:\s+phase: restore/u);
    assert.ok(phases[1].includes(build));
    const skipExact = "if: steps.forge-store.outputs.cache-hit != 'true'";
    assert.ok(phases[1].includes(skipExact), `${lane} must skip exact Forge store hits`);
    assert.match(phases[2], /phase: save\s+cache-key: \$\{\{ steps\.forge-store\.outputs\.cache-key \}\}/u);
  }
  assert.ok(storeAction.includes('value: ${{ steps.restore.outputs.cache-primary-key }}'));
  assert.match(storeAction, /inputs.phase == 'restore' && steps.store.outputs.prefix != ''\s+uses: actions\/cache\/restore@/u);
  assert.ok(storeAction.includes('value: ${{ steps.restore.outputs.cache-hit }}'));
  assert.ok(storeAction.includes('key: ${{ steps.store.outputs.prefix }}${{ steps.store.outputs.snapshot }}'));
  assert.doesNotMatch(storeAction, /hashFiles\('Cargo\.lock'\)/u);
  assert.ok(storeAction.includes('restore-keys: ${{ steps.store.outputs.prefix }}'));
  assert.match(storeAction, /inputs.phase == 'save' && github.event_name == 'push' && github.ref == 'refs\/heads\/remake'/u);
  assert.ok(storeAction.includes('startsWith(inputs.cache-key, steps.store.outputs.prefix)'));
  assert.match(storeAction, /store gc --max-size 10G\s+- if: steps.trim.outcome == 'success'\s+uses: actions\/cache\/save@/u);
  assert.equal(storeAction.split('path: ${{ steps.store.outputs.home }}/store').length, 3);
  assert.ok(storeAction.includes('key: ${{ inputs.cache-key }}'));
  assert.match(storeAction, /forge" store status/u);
});

test('Forge cache keys preserve Linux paths and require a valid Windows image', { skip: process.platform !== 'linux' }, (t) => {
  const script = storeScript('store');
  const prefix = `forge-store-${FORGE_VERSION}-rust${FORGE_TOOLCHAIN}-`;
  const directory = mkdtempSync(join(tmpdir(), 'forge-store-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const output = join(directory, 'output');
  const settings = (os, image = '', version = '', day = '20261231', run = '42') => {
    writeFileSync(output, '');
    const clock = 'date() { [[ "$*" == "-u +day-%Y%m%d" ]] && echo "day-$DAY"; }';
    const result = spawnSync('bash', ['-c', clock + '\n' + script], {
      env: {
        GITHUB_RUN_ID: run, GITHUB_RUN_ATTEMPT: '2', DAY: day, GITHUB_OUTPUT: output, PHASE: 'restore', RUNNER_OS: os,
        RUNNER_ARCH: 'X64', ImageOS: image, ImageVersion: version, RUSTUP_TOOLCHAIN: FORGE_TOOLCHAIN,
      },
      encoding: 'utf8',
    });
    assert.equal(result.status, 0, result.stderr);
    return readFileSync(output, 'utf8').trim();
  };
  assert.equal(settings('Linux'), `snapshot=day-20261231\nhome=${FORGE_OUTPUT_ROOT}/home\nprefix=${prefix}ubuntu24-X64-`);
  assert.equal(settings('Linux', '', '', '20261231', '43'), `snapshot=day-20261231\nhome=${FORGE_OUTPUT_ROOT}/home\nprefix=${prefix}ubuntu24-X64-`);
  assert.equal(settings('Linux', '', '', '20270101'), `snapshot=day-20270101\nhome=${FORGE_OUTPUT_ROOT}/home\nprefix=${prefix}ubuntu24-X64-`);
  const windows = `home=C:/fw-forge-home\nprefix=${prefix}msvc-X64-win25-1.0-mold3.1.0-`;
  const initial = settings('Windows', 'win25', '1.0');
  assert.equal(initial, `snapshot=day-20261231\n${windows}`);
  assert.equal(settings('Windows', 'win25', '1.0', '20261231', '43'), initial);
  assert.equal(settings('Windows', 'win25', '1.0', '20270101'), `snapshot=day-20270101\n${windows}`);
  assert.match(storeAction, /platform="msvc-\$RUNNER_ARCH-\$ImageOS-\$ImageVersion-mold3\.1\.0"/u);
  assert.doesNotMatch(storeAction, /platform="msvc-\$RUNNER_ARCH-\$ImageOS-\$ImageVersion"$/mu);
  assert.equal(settings('Windows'), '');
  assert.equal(settings('Windows', 'win25', 'bad\nversion'), '');
});

test('Forge trims the restored store and propagates cleanup failures before upload', { skip: process.platform !== 'linux' }, (t) => {
  const root = mkdtempSync(join(tmpdir(), 'forge gc-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, 'bin'));
  const executable = join(root, 'bin', 'forge');
  writeFileSync(executable, `#!/usr/bin/env bash
    echo "$FORGE_HOME|$FORGE_NATIVE_CACHE|$FORGE_OFFLINE|$*"
    exit "$STATUS"
  `, { mode: 0o755 });
  const script = `cygpath() { test "$1" = -u && echo "$2"; }\n${storeScript('trim')}`;
  const trim = (os, status) => spawnSync('bash', ['-e', '-c', script], {
    env: {
      PATH: process.env.PATH, GITHUB_WORKSPACE: root, RUNNER_OS: os, STATUS: String(status),
      STORE_HOME: os === 'Linux' ? `${FORGE_OUTPUT_ROOT}/home` : 'C:/fw-forge-home',
      TIKTOOLS_FORGE_DIST: root, TIKTOOLS_WINDOWS_FORGE_EXE: executable,
    },
    encoding: 'utf8',
  });
  for (const [os, settings] of [['Linux', `${root}/${FORGE_OUTPUT_ROOT}/home||`], ['Windows', 'C:/fw-forge-home|0|1']]) {
    const result = trim(os, 0);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout.trim(), `${settings}|store gc --max-size 10G`);
    assert.equal(trim(os, 9).status, 9);
  }
});

test('the host exercises the mock in its workspace without compiling standalone providers', () => {
  assert.equal(job(ci, 'live-provider'), undefined);
  assert.doesNotMatch(ci, /export-tiktok-provider|--manifest-path providers\/(?:tiktok|twitch)/u);
  assert.match(readFileSync('Cargo.toml', 'utf8'), /"providers\/mock"/u);
  assert.match(readFileSync('scripts/ci/forge-pilot.sh', 'utf8'), /--forge test --fast "\$\{packages\[@\]\}" --locked/u);
});

test('the Linux test runner pilot is opt-in and independent of required CI', () => {
  const pilot = job(ci, 'forge-pilot');
  assert.match(pilot, /if: github.event_name == 'workflow_dispatch' && inputs.suite == 'forge-pilot'/u);
  assert.match(runnerLabel(pilot), nobleRunner);
  assert.match(pilot, /timeout-minutes: 10/u);
  assert.match(pilot, /validation-tool: cargo/u);
  assert.match(pilot, /scripts\/ci\/forge-pilot\.sh cold/u);
  assert.match(pilot, /if: inputs.forge_warm\s+shell: bash\s+run: bash scripts\/ci\/forge-pilot\.sh warm/u);
  const runner = readFileSync('scripts/ci/forge-pilot.sh', 'utf8');
  assert.match(runner, /--forge test --fast "\$\{packages\[@\]\}" --locked/u);
  assert.match(runner, /verify-forge-pilot\.py/u);
  assert.doesNotMatch(pilot, /\s+needs:|continue-on-error|cargo-nextest|--forge nextest/u);
  assert.match(job(ci, 'changes'), /inputs.suite != 'forge-pilot'/u);
  assert.match(ci, /group: >-\s+ci-[\s\S]*?github\.run_id \}\}.*'-forge-pilot' \|\| ''/u);
  assert.doesNotMatch(job(ci, 'result').match(/needs:.*$/mu)[0], /forge-pilot/u);
});

test('the unified lane uses full Linux prerequisites', () => {
  assert.doesNotMatch(job(ci, 'rust'), /environment: headless/u);
  const setup = readFileSync('.github/actions/rust-forge-ci/action.yml', 'utf8');
  assert.match(setup, /environment:\s+description: .*\s+default: full/u);
  assert.match(setup, /if: inputs.environment == 'headless'[\s\S]*?pkg-config --exists dbus-1/u);
  for (const name of ['linux-deps', 'bun-ci', 'web-assets']) {
    assert.ok(setup.includes(`uses: ./.github/actions/${name}\n      if: inputs.environment == 'full'`));
  }
});

test('desktop jobs use strict Forge while the MSRV stays native', () => {
  assert.doesNotMatch(ci, /plugin-runtime:|tiktools-plugin-loader/u);
  const desktop = job(ci, 'desktop');
  const rust = job(ci, 'rust');
  assert.match(rust, /if: needs.changes.outputs.desktop == 'true'\s+run: .*--forge build -p tiktools-desktop --locked/u);
  assert.match(rust, /Check native inline broker on WebKitGTK\s+if: needs.changes.outputs.desktop == 'true' && needs.changes.outputs.checkNativeDevBroker == 'true'/u);
  assert.match(rust, /grep -F 'NATIVE_INLINE_BROKER_OK WebKitGTK'/u);
  assert.doesNotMatch(desktop, /WebKitGTK|--forge/u);
  assert.match(runnerLabel(desktop), windowsRunner);
  assert.match(desktop, /forge-windows-pilot\.ps1 -Mode Desktop/u);
  assert.match(desktop, /Install mold Windows linker[\s\S]*install-windows-mold\.ps1/u);
  assert.doesNotMatch(desktop, /choco install llvm|lld-link/u);
  const windows = readFileSync('scripts/ci/forge-windows-pilot.ps1', 'utf8');
  assert.match(windows, /Run-Native \$forge \(@\('build'\) \+ \$strict/u);
  assert.match(windows, /check-windows-pe\.ts.*CARGO_TARGET_DIR\/release\/tiktools-desktop\.exe/u);
  assert.match(windows, /CARGO_TARGET_X86_64_PC_WINDOWS_MSVC_LINKER = 'mold-link'/u);
  assert.doesNotMatch(job(ci, 'msrv'), /--forge|uses: \.\/\.github\/actions\/forge/u);
  const mold = readFileSync('scripts/ci/install-windows-mold.ps1', 'utf8');
  assert.match(mold, /\$Version = '3\.1\.0'/u);
  assert.match(mold, /mold-\$Version-x86_64-windows\.zip/u);
  assert.match(mold, /7809959a179e9d8f466e840656c92db50d6b7ad31fc02db66bb747d058c8ca82/u);
  assert.match(mold, /mold-link\.exe/u);
  assert.match(mold, /mold-lib\.exe/u);
  assert.match(mold, /rui314\/mold\/releases\/download\/v\$Version/u);
});

test('Windows recovery installs mold from the workflow revision for historical tags', () => {
  const recovery = job(workflow('release-recover'), 'build');
  const checkout = recovery.split('      - name: Check out release build action\n')[1]
    ?.split('\n      - name:')[0];
  assert.ok(checkout, 'recovery must check out the current mold installer');
  assert.match(checkout, /ref: \$\{\{ github\.sha \}\}/u);
  assert.match(checkout, /path: recovery-build-tools/u);
  assert.match(checkout, /sparse-checkout: \|\s+\.github\/actions\/release-build\s+scripts\/ci\/install-windows-mold\.ps1/u);
  assert.match(recovery, /git -C recovery-build-tools rev-parse HEAD[\s\S]*uses: \.\/recovery-build-tools\/\.github\/actions\/release-build/u);
  const install = recovery.split('      - name: Install mold Windows linker\n')[1]
    ?.split('\n      - name:')[0];
  assert.ok(install, 'recovery must install mold');
  assert.match(install, /Move-Item recovery-build-tools \$tooling/u);
  assert.match(install, /Join-Path \$tooling 'scripts\/ci\/install-windows-mold\.ps1'/u);
  assert.doesNotMatch(install, /\.\/scripts\/ci\/install-windows-mold\.ps1/u);
  assert.ok(recovery.indexOf('Check out release build action') < recovery.indexOf('Install mold Windows linker'));
  assert.ok(recovery.indexOf('Install mold Windows linker') < recovery.indexOf('Build release desktop binary'));
  const cargo = readFileSync('.cargo/config.toml', 'utf8');
  assert.match(cargo, /\[target\.x86_64-pc-windows-msvc\]\s+linker = "mold-link"/u);
});

test('Windows pilots can run exact parity and matched workspace controls', () => {
  const pilot = job(workflow('forge-windows-pilot'), 'compare');
  assert.match(pilot, /inputs\.suite == 'parity' && '\["Parity"\]'/u);
  assert.match(pilot, /inputs\.suite == 'workspace' && '\["Workspace"\]'/u);
  assert.match(pilot, /inputs\.suite == 'workspace-llvm' && '\["WorkspaceLlvm"\]'/u);
  assert.doesNotMatch(pilot, /CargoLock|CargoPlugin|continue-on-error/u);
  const windows = readFileSync('scripts/ci/forge-windows-pilot.ps1', 'utf8');
  assert.match(windows, /@\('test', '--fast'\) \+ \$options \+ @\('--workspace'/u);
  assert.match(windows, /Compare-Object \$stock \$native -CaseSensitive/u);
});

test('required Windows Forge builds share a host-image-specific store', () => {
  const desktop = job(ci, 'desktop');
  const steps = Object.fromEntries(desktop.split(/\n      - name: /).slice(1).map((entry) => {
    const [name, ...body] = entry.split('\n');
    return [name, body.join('\n')];
  }));
  assert.match(desktop.split('\n    steps:')[0], /TIKTOOLS_FORGE_STORE: '1'/u);
  const restoreInputs = steps['Restore Windows Cargo dependency inputs'];
  assert.match(restoreInputs, /C:\/c\/registry\/index\s+C:\/c\/registry\/cache\s+C:\/c\/git\/db/u);
  assert.doesNotMatch(restoreInputs, /C:\/c\/registry\/src|C:\/c\/git\/checkouts/u);
  assert.doesNotMatch(restoreInputs, /^\s+target\s*$/mu);
  assert.match(restoreInputs, /cargo-inputs-windows-v2-\$\{\{ runner\.arch \}\}-\$\{\{ hashFiles\('Cargo\.lock'\) \}\}/u);
  assert.doesNotMatch(restoreInputs, /cargo-inputs-windows-v1-/u);
  const saveInputs = steps['Save Windows Cargo dependency inputs'];
  const trusted = "github.event_name == 'push' && github.ref == 'refs/heads/remake'";
  assert.ok(saveInputs.includes(trusted));
  assert.ok(saveInputs.includes("steps.windows-cargo-inputs.outputs.cache-hit != 'true'"));
  assert.match(saveInputs, /C:\/c\/registry\/index\s+C:\/c\/registry\/cache\s+C:\/c\/git\/db/u);
  assert.doesNotMatch(saveInputs, /C:\/c\/registry\/src|C:\/c\/git\/checkouts/u);
  const windows = readFileSync('scripts/ci/forge-windows-pilot.ps1', 'utf8');
  assert.match(windows, /\$useStore = \$env:TIKTOOLS_FORGE_STORE -eq '1' -and \$Mode -in @\('Desktop', 'WebView'\)/u);
  assert.match(windows, /\$env:FORGE_HOME = if \(\$useStore\) \{ 'C:\\fw-forge-home' \}/u);
  assert.match(windows, /if \(\$useStore\) \{\s*\$strict = @\('--no-llvm-fallback', '--unwind'\)/u);
  assert.doesNotMatch(job(workflow('forge-windows-pilot'), 'compare'), /TIKTOOLS_FORGE_STORE/u);
});

test('CI and manual diagnostics share the same pinned, verified Forge provisioning', () => {
  const action = readFileSync('.github/actions/forge/action.yml', 'utf8');
  assert.ok(action.includes(`artifact=forge-${FORGE_VERSION}-x86_64-unknown-linux-gnu.tar.gz`));
  assert.ok(action.includes(`cargo +${FORGE_TOOLCHAIN} fetch --locked --target x86_64-unknown-linux-gnu`));
  assert.match(action, /[a-f0-9]{64} {2}\$artifact" \| sha256sum --check[\s\S]+tar -xzf/u);
  assert.doesNotMatch(action, /CARGO_NET_OFFLINE:\s*['"]?false/u);
  assert.match(action, /CARGO_NET_GIT_FETCH_WITH_CLI: 'true'\s+run: cargo \+[\d.]+ fetch --locked/u);
  assert.match(job(workflow('forge'), 'forge-compiler'), /uses: \.\/\.github\/actions\/forge/u);
  assert.doesNotMatch(job(ci, "frontend"), /utilitycss-bin-forge/u);
  assert.ok(FORGE_OUTPUT_ROOT.endsWith(FORGE_VERSION));
});

test('Ubuntu 22.04 is confined to release packaging with an isolated AppImage smoke', () => {
  for (const name of ['release', 'release-recover']) {
    const source = job(workflow(name), 'build');
    assert.match(source, /ubuntu:22\.04/u);
    assert.match(source, /xvfb-run -a bun .*smoke-appimage\.ts/u);
    assert.doesNotMatch(source, /--forge|rust-test-sharded|\bnextest\b/u);
  }
  for (const name of ['ci', 'demo-publish', 'codeql', 'feed']) {
    assert.doesNotMatch(workflow(name), /ubuntu:22\.04/u);
  }
  assert.match(workflow('codeql'), /build-mode: none/u);
});

test('Windows release packaging uses verified Forge output instead of restored stock artifacts', () => {
  const release = job(workflow('release'), 'build');
  assert.match(release, /Build Windows release desktop binary with verified Forge/u);
  assert.match(release, /Install mold Windows linker[\s\S]*install-windows-mold\.ps1/u);
  assert.match(release, /RUSTUP_TOOLCHAIN: 1\.100\.1-x86_64-pc-windows-msvc\s+run: \.\/scripts\/ci\/forge-windows-pilot\.ps1 -Mode Release/u);
  assert.match(release, /Build Linux release desktop binary\s+if: runner\.os != 'Windows'\s+run: node scripts\/build\/cargo-with-linker\.mjs build -p tiktools-desktop --release --locked/u);
  assert.match(release, /uses: \.\/\.github\/actions\/release-build/u);
  const setup = readFileSync('.github/actions/release-build/action.yml', 'utf8');
  const windowsCache = setup.split('    - name: Cache Cargo dependency inputs (Windows)\n')[1]
    ?.split('\n    - name:')[0];
  assert.ok(windowsCache, 'Windows dependency-input cache must exist');
  assert.match(windowsCache, /C:\/c\/registry\/index\s+C:\/c\/registry\/cache\s+C:\/c\/git\/db/u);
  assert.match(windowsCache, /cargo-release-v3-/u);
  assert.doesNotMatch(windowsCache, /C:\/c\/registry\/src|C:\/c\/git\/checkouts/u);
  assert.doesNotMatch(windowsCache, /^\s+target\s*$/mu);

  const script = readFileSync('scripts/ci/forge-windows-pilot.ps1', 'utf8');
  assert.match(script, /ValidateSet\([^\n]*'Release'/u);
  const mode = script.match(/^if \(\$Mode -eq 'Release'\) \{\r?\n([\s\S]*?)^\}\r?$/mu)?.[1];
  assert.ok(mode, 'isolated Windows release mode must exist');
  assert.match(mode, /\$forgeTarget = 'C:\\fw-release-target'/u);
  assert.match(mode, /\$env:CARGO_BUILD_BUILD_DIR = 'C:\\fw-release-build'/u);
  assert.match(mode, /Run-Native \$forge \(@\('build'\) \+ \$strict \+ @\('--release', '--locked', '-p', 'tiktools-desktop'\)\)/u);
  assert.match(mode, /Run-Native node @\('scripts\/release\/check-windows-pe\.ts', \$built\)/u);
  assert.match(mode, /Copy-Item \$built \(Join-Path \$packageTarget 'tiktools-desktop\.exe'\) -Force/u);
  assert.match(mode, /Get-FileHash.*SHA256/u);
  assert.match(mode, /in \$buildSeconds s; SHA256/u);
  assert.doesNotMatch(mode, /CARGO_PROFILE_RELEASE_OPT_LEVEL/u);
});

test('MSRV restores only matching compiled dependencies and cleans local crates before saving', () => {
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
  const target = steps['Restore compiled MSRV dependencies'];
  assert.match(target, /id: msrv-target/u);
  assert.match(target, /uses: actions\/cache\/restore@/u);
  assert.match(target, /if: steps\.msrv-inputs\.outcome == 'success' && steps\.msrv-inputs\.outputs\.target-key != ''/u);
  assert.match(target, /path: target\/debug\/build\n +key: \$\{\{ steps\.msrv-inputs\.outputs\.target-key \}\}/u);
  assert.doesNotMatch(target, /restore-keys:/u);
  assert.match(steps['Check workspace on MSRV'], /MSRV_TOOLCHAIN \}\} check --workspace --locked/u);
  assert.match(steps['Test client and CLI on MSRV'], /MSRV_TOOLCHAIN \}\} test -p tiktools-client -p tiktools-cli --locked/u);
  const clean = steps['Remove workspace artifacts from the MSRV cache'];
  assert.match(clean, /id: msrv-clean/u);
  assert.match(clean, /github\.event_name == 'push' && github\.ref == 'refs\/heads\/remake'/u);
  assert.match(clean, /steps\.msrv-inputs\.outcome == 'success' && steps\.msrv-inputs\.outputs\.target-key != ''/u);
  assert.match(clean, /steps\.msrv-target\.outputs\.cache-hit != 'true'/u);
  assert.match(clean, /MSRV_TOOLCHAIN \}\} clean --workspace --locked --offline/u);
  assert.ok(msrv.indexOf('Test client and CLI on MSRV') < msrv.indexOf('id: msrv-clean'));
  const save = steps['Save compiled MSRV dependencies'];
  assert.match(save, /if: steps\.msrv-clean\.outcome == 'success'/u);
  assert.match(save, /uses: actions\/cache\/save@/u);
  assert.match(save, /path: target\/debug\/build\n +key: \$\{\{ steps\.msrv-inputs\.outputs\.target-key \}\}/u);
});

test('MSRV fingerprint is stable and rejects a different build input', { skip: process.platform !== 'linux' }, (t) => {
  const source = job(ci, 'msrv').split('      - name: Fingerprint MSRV build inputs\n')[1]
    .split('\n      - name:')[0].split('        run: |\n')[1]
    .split('\n').map((line) => line.slice(10)).join('\n');
  const tmp = mkdtempSync(join(tmpdir(), 'msrv-fingerprint-'));
  t.after(() => rmSync(tmp, { recursive: true, force: true }));
  // Git hooks may pass the parent repository's index and worktree to tests.
  const gitEnv = { PATH: process.env.PATH, HOME: tmp, GIT_CONFIG_NOSYSTEM: '1' };
  const environment = {
    ...gitEnv, FAIL_PROBE: '',
    GITHUB_OUTPUT: join(tmp, 'output'), GITHUB_WORKSPACE: '/runner/tiktools',
    ImageOS: 'ubuntu24', ImageVersion: '20261213.1', RUNNER_ARCH: 'X64',
    MSRV_TOOLCHAIN: '1.100.0', COMPILER: '1.100.0',
    INSTALLED: 'lib-a=1:amd64;lib-b=2:all',
  };
  const preamble = [
    'git() { test "$FAIL_PROBE" != git || return 9; command git "$@"; }',
    'rustc() { test "$FAIL_PROBE" != rustc || return 9; test "$*" = "+$MSRV_TOOLCHAIN -vV" && printf "%s\\n" "$COMPILER"; }',
    'dpkg-query() { test "$FAIL_PROBE" != dpkg || return 9; printf "%s\\n" "$INSTALLED" | tr ";" "\\n"; }',
    'sha256sum() { test "$FAIL_PROBE" != digest || return 9; command sha256sum; }',
  ].join('\n');
  const key = (overrides = {}) => {
    const env = { ...environment, ...overrides };
    rmSync(env.GITHUB_OUTPUT, { force: true });
    const result = spawnSync('bash', ['-c', `${preamble}\n${source}`], { cwd: tmp, env, encoding: 'utf8', timeout: 5000 });
    assert.equal(result.status, 0, result.stderr);
    if (!env.ImageOS || !env.ImageVersion || env.FAIL_PROBE) {
      assert.throws(() => readFileSync(env.GITHUB_OUTPUT, 'utf8'), { code: 'ENOENT' });
      assert.match(result.stdout, env.FAIL_PROBE ? /fingerprint failed/u : /No hosted image version/u);
      return '';
    }
    return readFileSync(env.GITHUB_OUTPUT, 'utf8').trim();
  };
  const git = (...args) => {
    const result = spawnSync('git', args, { cwd: tmp, env: gitEnv, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
  };
  git('init', '--quiet');
  const stage = (file, content) => {
    mkdirSync(dirname(join(tmp, file)), { recursive: true });
    writeFileSync(join(tmp, file), content);
    git('add', '--', file);
  };
  stage('Cargo.lock', 'original');
  const baseline = key();
  assert.match(baseline, /^target-key=cargo-msrv-deps-v2-X64-[0-9a-f]{64}$/u);
  stage('member/lib.rs', 'pub fn changed() {}');
  assert.equal(key(), baseline);
  assert.equal(key({ INSTALLED: 'lib-b=2:all;lib-a=1:amd64' }), baseline);
  for (const changed of [
    { COMPILER: '1.100.1' },
    { INSTALLED: 'lib-a=2:amd64;lib-b=2:all' },
    { ImageVersion: '20261213.2' }, { GITHUB_WORKSPACE: '/runner/another-checkout' },
  ]) assert.notEqual(key(changed), baseline);
  assert.equal(key({ ImageVersion: '' }), '');
  for (const FAIL_PROBE of ['git', 'rustc', 'dpkg', 'digest']) assert.equal(key({ FAIL_PROBE }), '', FAIL_PROBE);
  for (const path of [
    'Cargo.lock', 'Cargo.toml', 'member/Cargo.toml', '.cargo/config.toml',
    '.github/workflows/ci.yml', 'scripts/build/cargo-with-linker.mjs', 'rust-toolchain.toml',
  ]) {
    const previous = key();
    stage(path, 'updated');
    assert.notEqual(key(), previous, path);
  }
});
