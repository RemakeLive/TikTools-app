import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { shouldRunForgePilot } from '../../../scripts/ci-scope.mjs';

test('Forge aggregation is selected only for its Rust and provisioning inputs', () => {
  for (const path of [
    'Cargo.lock', 'Cargo.toml', 'crates/tiktools-aggregation/src/lib.rs',
    'tests/rust/tiktools-aggregation/aggregation.rs', 'scripts/lib/forge-compiler.mjs',
    '.github/workflows/ci.yml',
  ]) {
    assert.equal(shouldRunForgePilot({ eventName: 'pull_request', changedPaths: ['README.md', path] }), true, path);
  }
});

test('Forge does not spend a runner on irrelevant paths or an unreliable comparison', () => {
  const cases = [
    [], ['docs/README.md', 'src/web/App.vue'], ['crates/tiktools-cli/src/lib.rs'],
    ['.github/workflows/site.yml'], ['Cargo.lock', '../invalid'], undefined,
  ];
  for (const changedPaths of cases) {
    assert.equal(shouldRunForgePilot({ eventName: 'pull_request', changedPaths }), false);
  }
});

test('Forge does not duplicate runs on pushes, release callers or manual CI requests', () => {
  for (const eventName of ['push', 'workflow_dispatch', 'workflow_call', 'pull_request_target']) {
    assert.equal(shouldRunForgePilot({ eventName, changedPaths: ['Cargo.lock'] }), false);
  }
});

test('Forge is bounded, target-strict, and not a dependency of the required result', () => {
  const workflow = readFileSync('.github/workflows/ci.yml', 'utf8');
  const [pilot, required] = workflow.split('\n  forge-pilot:\n')[1].split('\n  result:\n');
  assert.match(pilot, /github\.event_name == 'pull_request' && needs\.changes\.outputs\.forgePilot == 'true'/u);
  assert.match(pilot, /runs-on: ubuntu-24\.04/u);
  assert.match(pilot, /timeout-minutes: 10/u);
  assert.match(pilot, /--forge test --locked -p tiktools-aggregation/u);
  assert.match(pilot, /persist-credentials: false/u);
  assert.doesNotMatch(pilot, /continue-on-error|uses: actions\/cache/u);
  assert.match(required, /needs: \[changes, docs, frontend, rust, msrv, plugin-runtime, desktop\]/u);
});

test('manual and automatic Forge provisioning pin exactly the same verified release', () => {
  const manual = readFileSync('.github/workflows/site.yml', 'utf8');
  const automatic = readFileSync('.github/workflows/ci.yml', 'utf8');
  const pin = /rustup toolchain install ([\d.]+) --profile minimal[\s\S]+?artifact=([^\s]+)[\s\S]+?echo "([0-9a-f]{64}) {2}\$artifact"/u;
  const manualPin = manual.match(pin)?.slice(1);
  const automaticPin = automatic.split('\n  forge-pilot:\n')[1].match(pin)?.slice(1);
  assert.equal(manualPin?.length, 3);
  assert.deepEqual(automaticPin, manualPin);
});


test('hosted Forge fetches locked inputs explicitly before the offline build', () => {
  for (const [workflow, job, run] of [
    ['ci.yml', 'forge-pilot', 'Test aggregation with strict Forge codegen'],
    ['site.yml', 'forge-compiler', 'Run the selected Rust check without target LLVM fallback'],
  ]) {
    const source = readFileSync(`.github/workflows/${workflow}`, 'utf8').split(`\n  ${job}:\n`)[1];
    const fetch = source.indexOf('cargo +1.100.1 fetch --locked --target x86_64-unknown-linux-gnu');
    assert.ok(fetch > 0 && source.indexOf(run) > fetch);
    assert.doesNotMatch(source, /CARGO_NET_OFFLINE:\s*['"]?false/u);
  }
});
