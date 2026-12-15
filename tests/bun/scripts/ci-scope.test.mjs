import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { eventComparison, fullScope, scopeForPaths, selectScope, shouldCheckLiveFeed, shouldCheckNativeDevBroker, shouldCheckPluginTimeoutFixture } from '../../../scripts/ci-scope.mjs';

test('content, translations and checker changes run only documentation checks', () => {
  for (const path of ['docs/content/es/user/live/feed.md', 'docs/scripts/check.ts', 'docs/locales.ts', 'docs/package.json']) {
    const { docs, ...other } = scopeForPaths([path]);
    assert.equal(docs, true);
    assert.ok(Object.values(other).every(value => !value));
  }
});

test('recipe parsers select the docs tests alongside the frontend', () => {
  for (const name of ['rule-templates', 'rule-profiles']) {
    const scope = scopeForPaths([`src/web/entities/rule-template/lib/${name}.ts`]);
    assert.deepEqual(scope, { ...scopeForPaths([]), frontend: true, docs: true });
  }
  assert.equal(scopeForPaths(['src/web/entities/other/example.ts']).docs, false);
});

test('demo and guided help changes check documentation alongside the frontend', () => {
  for (const path of ['src/web/demo/tours.ts', 'src/web/features/guided-help/tours/index.ts', 'docs/examples/ButtonsExample.vue']) {
    const scope = scopeForPaths([path]);
    assert.equal(scope.docs, true);
    assert.equal(scope.frontend, true);
    assert.equal(scope.rust, false);
  }
});

test('readme and unrelated frontend changes skip documentation checks', () => {
  assert.equal(scopeForPaths(['README.md', 'src/web/app/main.ts']).docs, false);
});

test('real Vue, demo and browser tests keep the frontend gate', () => {
  for (const path of ['src/web/app/main.ts', 'src/web/demo/main.ts', 'docs/examples/ButtonsExample.vue', 'tests/site/demo.spec.ts', 'vitest.config.ts', 'vite.demo.config.ts']) {
    const scope = scopeForPaths([path]); assert.equal(scope.frontend, true); assert.equal(scope.rust, false);
  }
});
test('native sources, build scripts, lockfiles and unknown paths preserve every gate', () => {
  for (const path of ['crates/tiktools-core/src/lib.rs', 'Cargo.toml', 'Cargo.lock', 'bun.lock', 'package.json', 'scripts/task.ts', '.github/workflows/ci.yml', 'new-build-system.toml']) assert.deepEqual(scopeForPaths([path]), fullScope());
});
test('standalone provider source, lockfiles and packaging select required provider validation', () => {
  for (const path of [
    'providers/tiktok/src/main.rs', 'providers/tiktok/Cargo.lock', 'providers.lock',
    'scripts/export-tiktok-provider.ts', 'crates/tiktools-provider-api/src/lib.rs',
  ]) assert.equal(selectScope({ eventName: 'pull_request', changedPaths: [path] }).providerRuntime, true, path);
  assert.equal(selectScope({ eventName: 'workflow_dispatch', suite: 'native' }).providerRuntime, true);
  assert.equal(selectScope({ eventName: 'workflow_dispatch', suite: 'frontend' }).providerRuntime, false);
  assert.equal(selectScope({ eventName: 'push', changedPaths: ['docs/index.md'] }).providerRuntime, false);
});

test('mixed changes, deletions and renames cannot hide a native change', () => {
  assert.deepEqual(scopeForPaths(['docs/content/en/index.md', 'src/web/App.vue', 'crates/removed.rs']), fullScope());
  assert.deepEqual(scopeForPaths(['../bad', 'docs/index.md']), fullScope());
});
test('manual full/native/frontend modes and unreliable comparisons are explicit', () => {
  assert.deepEqual(selectScope({ eventName: 'push' }), fullScope());
  assert.deepEqual(selectScope({ eventName: 'workflow_dispatch', suite: 'full', changedPaths: [] }), fullScope());
  assert.deepEqual(
    selectScope({ eventName: 'workflow_dispatch', suite: 'docs' }),
    scopeForPaths(['docs/content/en/index.md']),
  );
  assert.equal(selectScope({ eventName: 'workflow_dispatch', suite: 'native' }).rust, true);
  assert.equal(selectScope({ eventName: 'workflow_dispatch', suite: 'frontend' }).rust, false);
  assert.deepEqual(selectScope({ eventName: 'push', forceFull: true, changedPaths: ['docs/index.md'] }), fullScope());
});
test('PR selection compares the tested merge to its base, excluding unrelated base changes', () => {
  const event = { pull_request: { base: { sha: 'base' }, head: { sha: 'outdated-branch' } } };
  assert.deepEqual(eventComparison('pull_request', event, 'merge'), { base: 'base', head: 'merge' });
  assert.equal(eventComparison('pull_request', event).head, undefined);
});

test('push selection uses the complete push range and dispatch has no comparison', () => {
  assert.deepEqual(eventComparison('push', { before: 'before', after: 'after' }), { base: 'before', head: 'after' });
  assert.equal(eventComparison('workflow_dispatch', {}), null);
});

test('release workflows, the feed verifier and its CI test select the feed check', () => {
  const paths = [
    '.github/workflows/ci.yml',
    '.github/workflows/feed.yml',
    '.github/workflows/release.yml',
    '.github/workflows/release-recover.yml',
    'scripts/ci-scope.mjs',
    'scripts/verify-live-feed.sh',
    'tests/bun/scripts/ci-scope.test.mjs',
    'tests/shell/verify-live-feed.sh',
  ];
  for (const eventName of ['pull_request', 'push']) {
    for (const path of paths) {
      assert.equal(shouldCheckLiveFeed({ eventName, changedPaths: ['README.md', path] }), true, path);
    }
  }
});

test('the feed check skips changes outside its inputs and preserves the six job gates', () => {
  const unrelated = ['docs/index.md', 'src/web/App.vue', 'crates/example.rs', '.github/workflows/site.yml'];
  assert.equal(shouldCheckLiveFeed({ eventName: 'pull_request', changedPaths: unrelated }), false);
  assert.equal(shouldCheckLiveFeed({ eventName: 'push', changedPaths: [] }), false);
  assert.deepEqual(scopeForPaths(['.github/workflows/release.yml']), fullScope());
  assert.deepEqual(scopeForPaths(['tests/shell/verify-live-feed.sh']), scopeForPaths([]));
  assert.deepEqual(scopeForPaths(['tests/shell/verify-live-feed.sh', 'crates/example.rs']), fullScope());
});

test('the feed check runs on a full or unknown comparison, not an explicit unrelated manual suite', () => {
  assert.equal(shouldCheckLiveFeed({ eventName: 'pull_request' }), true);
  assert.equal(shouldCheckLiveFeed({ eventName: 'push', changedPaths: ['../bad'] }), true);
  assert.equal(shouldCheckLiveFeed({ eventName: 'workflow_call', forceFull: true, changedPaths: [] }), true);
  assert.equal(shouldCheckLiveFeed({ eventName: 'workflow_dispatch', suite: 'full' }), true);
  for (const suite of ['docs', 'frontend', 'native']) {
    assert.equal(shouldCheckLiveFeed({ eventName: 'workflow_dispatch', suite }), false);
  }
});

test('the workflow runs the bounded feed regression inside the selector job', () => {
  const workflow = readFileSync('.github/workflows/ci.yml', 'utf8');
  const changes = workflow.split('\n  changes:\n')[1].split('\n  docs:\n')[0];
  assert.match(changes, /if: steps\.scope\.outputs\.checkLiveFeed != 'false'/);
  assert.match(changes, /timeout-minutes: 1\s+run: bash tests\/shell\/verify-live-feed\.sh/);
});

test('Windows stress follows changes, with a full fallback for unknown comparisons', () => {
  const fixture = 'crates/tiktools-plugin-loader/src/process.rs';
  assert.equal(shouldCheckPluginTimeoutFixture({ eventName: 'pull_request', changedPaths: [fixture] }), true);
  assert.equal(shouldCheckPluginTimeoutFixture({ eventName: 'push', changedPaths: ['crates/tiktools-plugin-loader/src/lib.rs'] }), false);
  assert.equal(shouldCheckPluginTimeoutFixture({ eventName: 'pull_request', changedPaths: ['../bad'] }), true);
  assert.equal(shouldCheckPluginTimeoutFixture({ eventName: 'push' }), true);
  assert.equal(shouldCheckPluginTimeoutFixture({ eventName: 'workflow_call', forceFull: true, changedPaths: [] }), true);
  assert.equal(shouldCheckPluginTimeoutFixture({ eventName: 'workflow_dispatch', suite: 'full' }), true);
  assert.equal(shouldCheckPluginTimeoutFixture({ eventName: 'workflow_dispatch', suite: 'native' }), true);
  for (const suite of ['docs', 'frontend']) {
    assert.equal(shouldCheckPluginTimeoutFixture({ eventName: 'workflow_dispatch', suite, changedPaths: [fixture] }), false);
  }
});

test('Windows stress reuses the ordinary plugin suite build with a bounded run', () => {
  const workflow = readFileSync('.github/workflows/ci.yml', 'utf8');
  const pluginRuntime = workflow.split('\n  plugin-runtime:\n')[1].split('\n  desktop:\n')[0];
  const [normal, stress] = pluginRuntime.split('      - name: Stress the isolated timeout fixture on native Windows');
  assert.match(normal, /if: runner\.os == 'Windows' && needs\.changes\.outputs\.checkPluginTimeoutFixture != 'true'/);
  assert.match(normal, /if: runner\.os == 'Windows' && needs\.changes\.outputs\.checkPluginTimeoutFixture == 'true'\s+timeout-minutes: 7/);
  assert.match(normal, /nextest list -p tiktools-plugin-loader --locked --list-type binaries-only --message-format json/);
  assert.match(normal, /nextest run --binaries-metadata "\$binaries"/);
  assert.match(normal, /nextest run -p tiktools-plugin-loader --locked/);
  assert.match(normal, /test -p tiktools-plugin-loader --locked --doc/);
  assert.match(stress, /if: runner\.os == 'Windows' && needs\.changes\.outputs\.checkPluginTimeoutFixture == 'true'\s+timeout-minutes: 2/);
  assert.match(stress, /leak-timeout = \{ period = "200ms", result = "fail" \}/);
  assert.match(stress, /nextest run --binaries-metadata "\$binaries" --config-file "\$config" --no-tests fail --retries 0 --stress-count 10 -E 'test\(=process::tests::timed_out_call_fails_open_and_leaves_the_child_for_reclaim\)'/);
  assert.match(stress, /finally \{\s+Remove-Item -LiteralPath \$binaries, \$config/);
});

const verifierTests = [
  'tests/bun/scripts/generate-update-manifest.test.ts',
  'tests/bun/scripts/update-verifier-laziness.test.ts',
];

test('the update verifier test pair alone selects only the frontend job', () => {
  const frontendOnly = { ...scopeForPaths([]), frontend: true };
  assert.deepEqual(scopeForPaths(verifierTests), frontendOnly);
  for (const path of verifierTests) {
    assert.deepEqual(scopeForPaths([path]), frontendOnly, path);
    assert.deepEqual(selectScope({ eventName: 'pull_request', changedPaths: [path] }), frontendOnly, path);
  }
});

test('the update verifier tests mixed with native, lockfile, release, workflow or unknown paths run every gate', () => {
  const companions = [
    'crates/tiktools-core/src/lib.rs',
    'Cargo.lock',
    'bun.lock',
    'scripts/generate-update-manifest.ts',
    'scripts/package-release.ts',
    '.github/workflows/release.yml',
    '.github/workflows/ci.yml',
    'new-build-system.toml',
  ];
  for (const companion of companions) {
    assert.deepEqual(scopeForPaths([...verifierTests, companion]), fullScope(), companion);
  }
});

test('the exception names the exact pair, not their directory', () => {
  const neighbours = [
    'tests/bun/scripts/bump-version.test.ts',
    'tests/bun/scripts/ci-scope.test.mjs',
    'tests/bun/scripts/lib/example.ts',
    'tests/bun/scripts/generate-update-manifest.test.ts.snap',
    'tests/bun/generate-update-manifest.test.ts',
  ];
  for (const path of neighbours) assert.deepEqual(scopeForPaths([path]), fullScope(), path);
});

test('the update verifier tests keep every gate on invalid comparisons or an explicit full run', () => {
  assert.deepEqual(selectScope({ eventName: 'pull_request' }), fullScope());
  assert.deepEqual(scopeForPaths([...verifierTests, '../bad']), fullScope());
  assert.deepEqual(selectScope({ eventName: 'pull_request', forceFull: true, changedPaths: verifierTests }), fullScope());
  assert.deepEqual(selectScope({ eventName: 'workflow_dispatch', suite: 'full', changedPaths: verifierTests }), fullScope());
});


test('native inline smoke follows broker changes, not unrelated PRs', () => {
  const paths = [
    'vendor/tiktools-plugin-sdk/provenance.json',
    'crates/tiktools-desktop/src/plugin_webview/assets.rs',
    'crates/tiktools-desktop/src/window/smoke/native_dev_origin.rs',
    'tests/fixtures/native-dev-broker/probe.mjs',
  ];
  for (const path of paths) {
    assert.equal(shouldCheckNativeDevBroker({ eventName: 'pull_request', changedPaths: [path] }), true, path);
  }
  assert.equal(shouldCheckNativeDevBroker({ eventName: 'pull_request', changedPaths: ['README.md'] }), false);
  assert.equal(shouldCheckNativeDevBroker({ eventName: 'pull_request' }), true);
  assert.equal(shouldCheckNativeDevBroker({ eventName: 'workflow_dispatch', suite: 'frontend' }), false);
});

test('desktop lanes require explicit native inline fixture completion within a bounded step', () => {
  const ci = readFileSync('.github/workflows/ci.yml', 'utf8');
  assert.match(ci, /checkNativeDevBroker: \$\{\{ steps\.scope\.outputs\.checkNativeDevBroker \}\}/u);
  const desktop = ci.split('\n  desktop:\n').at(-1).split('\n  result:\n')[0];
  for (const [engine, os] of [['WebKitGTK', 'Linux'], ['WebView2', 'Windows']]) {
    const step = desktop.split(`      - name: Check native inline broker on ${engine}`)[1].split('\n      - name: ')[0];
    assert.ok(step.includes(`runner.os == '${os}' && needs.changes.outputs.checkNativeDevBroker == 'true'`));
    assert.ok(step.includes('timeout-minutes: 10'));
    assert.ok(step.includes('--exact --ignored --test-threads=1 --nocapture'));
    assert.ok(step.includes(`NATIVE_INLINE_BROKER_OK ${engine}`));
  }
});
