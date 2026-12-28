import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { eventComparison, fullScope, scopeForPaths, selectScope, shouldCheckDemo, shouldCheckLiveFeed, shouldCheckNativeDevBroker } from '../../../scripts/ci/ci-scope.mjs';

test('content, translations and checker changes run only documentation checks', () => {
  for (const path of ['contracts/control-api.json', 'scripts/build/generate-site-artifacts.ts', 'scripts/lib/site-artifacts.ts', 'scripts/build/assemble-app-site.ts']) {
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
  for (const path of ['src/web/demo/tours.ts', 'src/web/features/guided-help/tours/index.ts', 'src/web/demo/examples/buttons.vue']) {
    const scope = scopeForPaths([path]);
    assert.equal(scope.docs, true);
    assert.equal(scope.frontend, true);
    assert.equal(scope.rust, false);
  }
});

test('readme and unrelated frontend changes skip documentation checks', () => {
  assert.equal(scopeForPaths(['README.md', 'src/web/app/main.ts']).docs, false);
});

const repositoryDocumentationPaths = [
  'AGENTS.md',
  'scripts/README.md',
  'tests/README.md',
  'tests/fixtures/remake-ui/README.md',
  'assets/intro.webp',
];

test('repository readmes and the README showcase image use the selector without native jobs', () => {
  for (const path of repositoryDocumentationPaths) {
    assert.deepEqual(scopeForPaths([path]), scopeForPaths([]), path);
  }
  for (const path of ['assets/tiktools-icon.png', 'tests/fixtures/remake-ui/Compact.vue', 'new-build-guide.md']) {
    assert.deepEqual(scopeForPaths([path]), fullScope(), path);
  }
});

test('the alias lint helper and demo recording tool select frontend, and the URL audit runs in the selector', () => {
  const frontendOnly = { ...scopeForPaths([]), frontend: true };
  for (const path of ['scripts/lib/import-aliases.ts', 'scripts/tools/record-intro.ts']) {
    assert.deepEqual(scopeForPaths([path]), frontendOnly, path);
  }
  assert.deepEqual(scopeForPaths(['scripts/ci/audit-upstream-urls.ts']), scopeForPaths([]));
  assert.match(readFileSync('.github/workflows/ci.yml', 'utf8'), /run: bun scripts\/ci\/audit-upstream-urls\.ts/);
});

test('real Vue, demo and browser tests keep the frontend gate', () => {
  for (const path of ['src/web/app/main.ts', 'src/web/demo/main.ts', 'src/web/demo/examples/buttons.vue', 'tests/e2e/demo.spec.ts', 'vitest.config.ts', 'src/web/demo/vite.config.ts']) {
    const scope = scopeForPaths([path]); assert.equal(scope.frontend, true); assert.equal(scope.rust, false);
  }
});

test('demo browser changes run the built demo and preserve other selected domains', () => {
  const spec = 'tests/demo-browser/phone-controls.spec.ts';
  assert.deepEqual(scopeForPaths([spec]), { ...scopeForPaths([]), frontend: true });
  for (const path of [spec, 'src/web/demo/main.ts', 'playwright.demo.config.ts', 'bun.lock']) {
    assert.equal(shouldCheckDemo({ changedPaths: [path] }), true);
  }
  assert.equal(shouldCheckDemo({ changedPaths: ['tests/e2e/app.spec.ts'] }), false);
  assert.equal(shouldCheckDemo({ changedPaths: undefined }), true);
  assert.equal(shouldCheckDemo({ eventName: 'workflow_dispatch', suite: 'frontend' }), true);
  assert.equal(shouldCheckDemo({ forceFull: true, changedPaths: [] }), true);
  assert.equal(scopeForPaths([spec, 'crates/tiktools-cli/src/main.rs']).rust, true);
  assert.deepEqual(scopeForPaths([spec, 'unknown']), fullScope());
  assert.equal(shouldCheckDemo({ changedPaths: ['unknown'] }), true);
  assert.deepEqual(scopeForPaths(['tests/demo-browser/build.rs']), fullScope());
});

test('site publication workflows select only their dedicated checks', () => {
  // Site specs and their configuration now live in RemakeLive/remakelive-studio-site.
  assert.deepEqual(scopeForPaths(['.github/workflows/demo-publish.yml']), { ...scopeForPaths([]), docs: true });
  assert.deepEqual(scopeForPaths(['.github/workflows/forge.yml']), scopeForPaths([]));
  assert.deepEqual(scopeForPaths(['.github/workflows/demo-publish.yml', 'tests/e2e/demo.spec.ts']), {
    ...scopeForPaths([]), docs: true, frontend: true,
  });
  assert.match(readFileSync('playwright.config.ts', 'utf8'), /testDir: '\.\/tests\/e2e'/);
});

test('schema publisher changes use the focused selector check without widening mixed changes', () => {
  const paths = ['.github/workflows/control-api-release.yml', 'tests/shell/control-api-release.test.mjs'];
  assert.deepEqual(scopeForPaths(paths), scopeForPaths([]));
  const source = 'crates/tiktools-core/src/lib.rs';
  assert.deepEqual(scopeForPaths([...paths, source]), scopeForPaths([source]));
  assert.deepEqual(scopeForPaths([...paths, '.github/workflows/new.yml']), fullScope());
  const ci = readFileSync('.github/workflows/ci.yml', 'utf8');
  assert.match(ci, /- name: Test the Control API schema publisher\n\s+timeout-minutes: 1\n\s+run: bun test tests\/shell\/control-api-release\.test\.mjs/);
});

test('native sources, build scripts, lockfiles and unknown paths preserve every gate', () => {
  for (const path of ['crates/tiktools-core/Cargo.toml', 'Cargo.toml', 'Cargo.lock', 'bun.lock', 'package.json', 'scripts/task.ts', '.github/workflows/ci.yml', 'new-build-system.toml']) assert.deepEqual(scopeForPaths([path]), fullScope());
});
test('a desktop-only change selects the leaf and its native gates', () => {
  assert.deepEqual(scopeForPaths(['crates/tiktools-desktop/src/main.rs']), {
    ...scopeForPaths([]), docs: true, rust: true, msrv: true, desktop: true, rustCrates: 'tiktools-desktop',
  });
});

test('core changes include every transitive workspace dependent', () => {
  assert.deepEqual(scopeForPaths(['crates/tiktools-core/src/lib.rs']), {
    ...scopeForPaths([]), docs: true, rust: true, rustVariants: true, msrv: true, desktop: true,
    rustCrates: 'tiktools-cli,tiktools-client,tiktools-control-api,tiktools-core,tiktools-desktop,tiktools-provider-mock',
  });
});

test('TLS changes include both native applications and local dependents', () => {
  const scope = scopeForPaths(['crates/tiktools-tls/src/lib.rs']);
  assert.equal(scope.rustCrates, [
    'tiktools-app-update', 'tiktools-cli', 'tiktools-client', 'tiktools-cloud-auth', 'tiktools-cloud-sync',
    'tiktools-control-api', 'tiktools-core', 'tiktools-desktop', 'tiktools-minimal-cloud',
    'tiktools-provider-mock', 'tiktools-tls',
  ].join(','));
  assert.equal(scope.desktop, true);
});

test('mixed frontend and Rust changes retain both scopes', () => {
  assert.deepEqual(scopeForPaths(['crates/tiktools-cli/src/main.rs', 'src/web/App.vue']), {
    ...scopeForPaths([]), docs: true, frontend: true, rust: true, rustVariants: true, msrv: true,
    rustCrates: 'tiktools-cli',
  });
  assert.deepEqual(scopeForPaths(['crates/tiktools-cli/src/main.rs', 'unknown']), fullScope());
});

test('multiple crates union their reverse-dependency closures', () => {
  const scope = scopeForPaths(['crates/tiktools-client/src/lib.rs', 'crates/tiktools-desktop/src/main.rs']);
  assert.equal(scope.rustCrates, 'tiktools-cli,tiktools-client,tiktools-desktop');
  assert.equal(scope.desktop, true);
});

test('native message catalog changes retain frontend locale contract checks', () => {
  assert.deepEqual(scopeForPaths(['crates/tiktools-core/src/services/catalog.rs']), {
    ...scopeForPaths(['crates/tiktools-core/src/lib.rs']), frontend: true,
  });
});

test('crate data and generated frontend resources retain the complete gates', () => {
  for (const path of [
    'bun.lock',
    'package.json',
    'crates/tiktools-core/src/services/builtin-templates.json',
    'crates/tiktools-core/Cargo.toml',
  ]) {
    assert.deepEqual(scopeForPaths([path]), fullScope(), path);
  }
});

test('standalone provider source, lockfiles and packaging select host contract validation', () => {
  for (const path of [
    'providers/tiktok/src/main.rs', 'providers/tiktok/Cargo.lock', 'providers.lock',
    'scripts/release/export-tiktok-provider.ts', 'providers/mock/tests/process.rs', 'providers/twitch/Cargo.lock',
  ]) assert.equal(selectScope({ eventName: 'pull_request', changedPaths: [path] }).rust, true, path);
  assert.equal(selectScope({ eventName: 'workflow_dispatch', suite: 'native' }).rust, true);
  assert.equal(selectScope({ eventName: 'workflow_dispatch', suite: 'frontend' }).rust, false);
  assert.equal(selectScope({ eventName: 'push', changedPaths: ['contracts/control-api.json'] }).rust, false);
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
    scopeForPaths(['contracts/control-api.json']),
  );
  assert.equal(selectScope({ eventName: 'workflow_dispatch', suite: 'native' }).rust, true);
  assert.equal(selectScope({ eventName: 'workflow_dispatch', suite: 'frontend' }).rust, false);
  assert.deepEqual(selectScope({ eventName: 'push', forceFull: true, changedPaths: ['contracts/control-api.json'] }), fullScope());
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
    'scripts/ci/ci-scope.mjs',
    'scripts/release/verify-live-feed.sh',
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
    'crates/tiktools-core/Cargo.toml',
    'Cargo.lock',
    'bun.lock',
    'scripts/release/generate-update-manifest.ts',
    'scripts/release/package-release.ts',
    '.github/workflows/release.yml',
    '.github/workflows/ci.yml',
    'new-build-system.toml',
  ];
  for (const companion of companions) {
    assert.deepEqual(scopeForPaths([...verifierTests, companion]), fullScope(), companion);
  }
});

test('unit and Bun changes select only frontend, including fixtures', () => {
  const frontendOnly = { ...scopeForPaths([]), frontend: true };
  for (const path of [
    'tests/unit/web/foo.test.ts',
    'tests/unit/web/fixture.json',
    'tests/bun/packages/x.test.ts',
    'tests/bun/scripts/ci-scope.test.mjs',
    'tests/bun/scripts/generate-update-manifest.test.ts.snap',
  ]) {
    assert.deepEqual(scopeForPaths([path]), frontendOnly, path);
  }
  assert.equal(shouldCheckLiveFeed({
    eventName: 'pull_request', changedPaths: ['tests/bun/scripts/ci-scope.test.mjs'],
  }), true);
  const coreScope = scopeForPaths(['crates/tiktools-core/src/lib.rs']);
  assert.deepEqual(scopeForPaths(['tests/unit/a.ts', 'crates/tiktools-core/src/lib.rs']), {
    ...coreScope, frontend: true,
  });
});

test('native integration and release orchestration test exceptions preserve every gate', () => {
  for (const path of [
    'tests/bun/scripts/bump-version.test.ts',
    'tests/bun/scripts/cargo-with-linker.test.mjs',
    'tests/bun/scripts/bounded-build.test.mjs',
    'tests/bun/scripts/check-version.test.ts',
    'tests/bun/scripts/export-tiktok-provider.test.ts',
    'tests/bun/scripts/forge-auto.test.mjs',
    'tests/bun/scripts/forge-compiler.test.mjs',
    'tests/bun/scripts/package-appimage-only.test.ts',
    'tests/bun/scripts/release-site-run.test.mjs',
    'tests/bun/scripts/rust-test-sharded.test.ts',
    'tests/bun/scripts/sign-provider-package.test.mjs',
    'tests/bun/scripts/verify-tls-providers.test.mjs',
    'tests/bun/scripts/lib/devkit-staging.integration.test.ts',
  ]) {
    assert.deepEqual(scopeForPaths([path]), fullScope(), path);
  }
});

const bunLibraryTestPaths = [
  'tests/bun/scripts/lib/appimage-smoke.test.ts',
  'tests/bun/scripts/lib/appimage-xkb.test.ts',
  'tests/bun/scripts/lib/napi-vm.test.ts',
  'tests/bun/scripts/lib/plugin-build.test.ts',
  'tests/bun/scripts/lib/provider-packaging.test.ts',
  'tests/bun/scripts/lib/provider-release.test.ts',
  'tests/bun/scripts/lib/standalone-tools.test.ts',
  'tests/bun/scripts/lib/test-shards.test.ts',
  'tests/bun/scripts/lib/verify-installers.test.ts',
];

test('Bun library tests are executed by the existing frontend-checks job', () => {
  const frontendOnly = { ...scopeForPaths([]), frontend: true };
  for (const path of bunLibraryTestPaths) assert.deepEqual(scopeForPaths([path]), frontendOnly, path);
  const workflow = readFileSync('.github/workflows/ci.yml', 'utf8');
  const checks = workflow.split('\n  frontend-checks:\n')[1].split('\n  frontend:\n')[0];
  assert.match(checks, /run: bun scripts\/ci\/frontend-ci\.ts --checks-only/);
  assert.match(readFileSync('scripts/ci/frontend-ci.ts', 'utf8'), /for \(const command of fastSuiteCommands\(\{ bun \}\)\)/);
  assert.match(readFileSync('scripts/lib/test-runner.ts', 'utf8'), /FAST_BUN_ROOTS = \['tests\/bun'\]/);
});

test('an import-alias migration like #432 selects frontend and docs without native jobs', () => {
  const paths = [
    'AGENTS.md',
    'scripts/README.md',
    'tests/README.md',
    ...bunLibraryTestPaths,
    'scripts/lib/import-aliases.ts',
    'scripts/ci/lint-custom.ts',
    'tests/shared/repository-path.ts',
    'tests/unit/automation/behavior/filter-corpus.test.ts',
    'src/web/demo/catalog/ComponentCatalog.vue',
    'contracts/control-api.json',
  ];
  const frontendAndDocs = { ...scopeForPaths([]), frontend: true, docs: true };
  assert.deepEqual(selectScope({ eventName: 'pull_request', changedPaths: paths }), frontendAndDocs);
  const native = 'crates/tiktools-desktop/src/main.rs';
  assert.deepEqual(scopeForPaths([...paths, native]), { ...scopeForPaths([native]), frontend: true });
  for (const path of [
    'scripts/lib/napi-vm.ts',
    'scripts/lib/provider-packaging.ts',
    'scripts/lib/verify-installers.ts',
    'scripts/lib/test-shards.ts',
    'scripts/tools/plugin-tour-testbed.ts',
    'scripts/task.ts',
    'package.json',
    'bun.lock',
    '.gitattributes',
    '.gitignore',
    'unknown.md',
  ]) {
    assert.deepEqual(scopeForPaths([...paths, path]), fullScope(), path);
  }
});

test('the update verifier tests keep every gate on invalid comparisons or an explicit full run', () => {
  assert.deepEqual(selectScope({ eventName: 'pull_request' }), fullScope());
  assert.deepEqual(scopeForPaths([...verifierTests, '../bad']), fullScope());
  assert.deepEqual(selectScope({ eventName: 'pull_request', forceFull: true, changedPaths: verifierTests }), fullScope());
  assert.deepEqual(selectScope({ eventName: 'workflow_dispatch', suite: 'full', changedPaths: verifierTests }), fullScope());
});


test('native inline smoke follows broker changes, not unrelated PRs', () => {
  const paths = [
    'contracts/web-sdk.json',
    'crates/tiktools-desktop/src/plugin_webview/assets.rs',
    'crates/tiktools-desktop/src/window/smoke/native_dev_origin.rs',
    'tests/fixtures/native-dev-broker/probe.mjs',
    'scripts/ci/forge-windows-pilot.ps1',
  ];
  for (const path of paths) {
    assert.equal(shouldCheckNativeDevBroker({ eventName: 'pull_request', changedPaths: [path] }), true, path);
  }
  assert.equal(shouldCheckNativeDevBroker({ eventName: 'pull_request', changedPaths: ['README.md'] }), false);
  assert.equal(shouldCheckNativeDevBroker({ eventName: 'pull_request' }), true);
  assert.equal(shouldCheckNativeDevBroker({ eventName: 'workflow_dispatch', suite: 'frontend' }), false);
});

test('pre-cohort top-level script paths select the same domains as cohort paths', () => {
  const pairs = [
    ['scripts/audit-upstream-urls.ts', 'scripts/ci/audit-upstream-urls.ts'],
    ['scripts/lint-custom.ts', 'scripts/ci/lint-custom.ts'],
    ['scripts/ci-scope.mjs', 'scripts/ci/ci-scope.mjs'],
    ['scripts/verify-live-feed.sh', 'scripts/release/verify-live-feed.sh'],
    ['scripts/export-tiktok-provider.ts', 'scripts/release/export-tiktok-provider.ts'],
    ['scripts/generate-update-manifest.ts', 'scripts/release/generate-update-manifest.ts'],
    ['scripts/package-release.ts', 'scripts/release/package-release.ts'],
  ];
  for (const [historical, current] of pairs) {
    assert.deepEqual(scopeForPaths([historical]), scopeForPaths([current]), historical);
  }
  for (const path of ['scripts/build-plugin-ui-host-resources.ts', 'scripts/forge-windows-pilot.ps1']) {
    assert.equal(shouldCheckNativeDevBroker({ eventName: 'pull_request', changedPaths: [path] }), true, path);
  }
});

test('desktop lanes require explicit native inline fixture completion within a bounded step', () => {
  const ci = readFileSync('.github/workflows/ci.yml', 'utf8');
  assert.match(ci, /checkNativeDevBroker: \$\{\{ steps\.scope\.outputs\.checkNativeDevBroker \}\}/u);
  const job = (name) => ci.split(`\n  ${name}:\n`)[1].split(/\n  [\w-]+:\n/u)[0];
  for (const [engine, lane, gate] of [
    ['WebKitGTK', 'rust', "needs.changes.outputs.desktop == 'true'"],
    ['WebView2', 'desktop', "runner.os == 'Windows'"],
  ]) {
    const step = job(lane).split(`      - name: Check native inline broker on ${engine}`)[1].split('\n      - name: ')[0];
    assert.ok(step.includes(`${gate} && needs.changes.outputs.checkNativeDevBroker == 'true'`));
    assert.ok(step.includes('timeout-minutes: 10'));
    assert.doesNotMatch(step, /continue-on-error/u);
    if (engine === 'WebKitGTK') {
      assert.match(step, /--forge test[\s\S]*--exact --ignored --test-threads=1 --nocapture/u);
      assert.match(step, /grep -F 'NATIVE_INLINE_BROKER_OK WebKitGTK'/u);
      continue;
    }
    assert.match(step, /run: \.\/scripts\/ci\/forge-windows-pilot\.ps1 -Mode WebView\s*$/u);
    const script = readFileSync('scripts/ci/forge-windows-pilot.ps1', 'utf8');
    const webview = script.match(/^if \(\$Mode -eq 'WebView'\) \{\r?\n([\s\S]*?)^\}\r?$/mu)?.[1];
    assert.ok(webview, 'isolated WebView mode must exist');
    assert.match(script, /\$strict = @\('--no-llvm-fallback', '--no-store', '--unwind'\)/u);
    assert.match(script, /if \(\$useStore\) \{\s*\$strict = @\('--no-llvm-fallback', '--unwind'\)/u);
    assert.match(webview, /Run-Native \$forge \(@\('test'\) \+ \$strict/u);
    assert.match(webview, /inline_broker_accepts_the_owned_native_dev_parent/u);
    assert.match(webview, /'--exact', '--ignored', '--test-threads=1', '--nocapture'/u);
    assert.match(webview, /if \(-not \(\$lines -cmatch 'NATIVE_INLINE_BROKER_OK WebView2'\)\) \{ throw /u);
    assert.doesNotMatch(webview, /Run-Native cargo|--llvm/u);
  }
});

test('shared JSON changes retain frontend checks and rebuild contract artifacts', () => {
  assert.deepEqual(scopeForPaths(['src/shared/json.ts']), {
    ...scopeForPaths([]), docs: true, frontend: true,
  });
});

test('empty automatic comparisons and unknown publisher paths retain full validation', () => {
  assert.deepEqual(selectScope({ eventName: 'pull_request', changedPaths: [] }), fullScope());
  assert.deepEqual(selectScope({ eventName: 'push', changedPaths: [] }), fullScope());
  assert.deepEqual(scopeForPaths(['.github/workflows/site.yml']), fullScope());
});

test('standalone Rust tests retain native gates and production changes invalidate references', () => {
  const integration = 'crates/tiktools-control-api/tests/remote_points_commands.rs';
  const production = 'crates/tiktools-control-api/src/lib.rs';
  const native = scopeForPaths([production]);
  assert.equal(native.docs, true);
  assert.equal(native.rust, true);
  assert.deepEqual(scopeForPaths([integration]), { ...native, docs: false });
  assert.deepEqual(scopeForPaths([integration, production]), native);
  assert.deepEqual(scopeForPaths([production, integration]), native);
});

test('Linux dependencies rotate APT archives and write refreshed downloads back to the cache', () => {
  const action = readFileSync('.github/actions/linux-deps/action.yml', 'utf8');
  const installer = readFileSync('scripts/ci/install-linux-deps.sh', 'utf8');
  const key = action.split('\n').find(line => line.trimStart().startsWith('key:'));
  assert.ok(key);
  assert.ok(key.includes('runner.arch'));
  assert.ok(key.includes("hashFiles('scripts/ci/install-linux-deps.sh'"));
  assert.ok(key.includes('steps.apt-cache-period.outputs.week'));
  assert.ok(action.includes('week=$(date -u +%G-%V)'));
  assert.ok(installer.includes('cp -f /var/cache/apt/archives/*.deb "$RUNNER_TEMP/apt-archives/"'));
});
