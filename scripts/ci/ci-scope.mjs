import { runSync } from '../lib/process-node.mjs';
import { standaloneRustTest } from '../lib/contract-inputs.mjs';
import { checkout, proofFor, verifiedRun } from './ci-merge.mjs';
import { appendFileSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const rustMap = JSON.parse(readFileSync(new URL('./ci-rust-map.json', import.meta.url), 'utf8'));

export const fullScope = () => ({ docs: true, frontend: true, rust: true, rustVariants: true, msrv: true, desktop: true });
const emptyScope = () => Object.fromEntries(Object.keys(fullScope()).map((key) => [key, false]));
const isComparisonPath = (path) => typeof path === 'string' && path.length > 0 && !path.includes('..') && !path.includes('\\');

// Pre-cohort top-level paths stay listed: a --no-renames diff reports the
// historical deletion alongside the cohort addition, and both must select
// the same domains.
const liveFeedCheckPaths = new Set([
  '.github/workflows/ci.yml',
  '.github/workflows/feed.yml',
  '.github/workflows/release.yml',
  '.github/workflows/release-recover.yml',
  '.github/actions/rust-toolchain/action.yml',
  '.github/actions/release-build/action.yml',
  '.github/actions/release-publish/action.yml',
  'scripts/lib/process-node.mjs',
  'scripts/ci/ci-scope.mjs',
  'scripts/ci-scope.mjs',
  'scripts/release/verify-live-feed.sh',
  'scripts/verify-live-feed.sh',
  'tests/bun/scripts/ci-scope.test.mjs',
  'tests/shell/verify-live-feed.sh',
]);

// Keep native integration and release tooling regressions on the complete gate
// set. The Bun library unit tests run in frontend-checks (fastSuiteCommands),
// including the AppImage/DEB fixtures and simulated native build targets. Their
// production script inputs still use the full fallback.
const fullScopeTestPaths = new Set([
  'tests/bun/scripts/bounded-build.test.mjs',
  'tests/bun/scripts/bump-version.test.ts',
  'tests/bun/scripts/cargo-with-linker.test.mjs',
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
]);

const repositoryDocumentationPaths = new Set([
  'AGENTS.md',
  'scripts/README.md',
  'tests/README.md',
  'tests/fixtures/remake-ui/README.md',
  'assets/intro.webp', // README showcase image; not a packaged asset.
]);

// This is a step in the selector job, not another validation domain.
export function shouldCheckLiveFeed({ eventName, forceFull = false, suite, changedPaths }) {
  if (forceFull || suite === 'full') return true;
  if (eventName === 'workflow_dispatch') return !['docs', 'frontend', 'native'].includes(suite);
  return !Array.isArray(changedPaths) || changedPaths.some((path) => !isComparisonPath(path) || liveFeedCheckPaths.has(path));
}

// The standalone demo has its own Playwright config and built entry point.
// Unknown comparisons keep coverage. Shared browser code can affect both apps.
export function shouldCheckDemo({ eventName, forceFull = false, suite, changedPaths }) {
  if (forceFull || suite === 'full') return true;
  if (eventName === 'workflow_dispatch') return suite === 'frontend';
  if (!Array.isArray(changedPaths)) return true;
  const scope = scopeForPaths(changedPaths);
  if (scope.frontend && scope.rust) return true;
  return changedPaths.some((path) => /^(src\/|tests\/(demo-browser|web-browser|shared)\/)/.test(path)
    || path === 'playwright.demo.config.ts' || path === 'playwright.web.config.ts');
}

// Run the native inline fixture only when its transport or pinned SDK changes.
export function shouldCheckNativeDevBroker({ eventName, forceFull = false, suite, changedPaths }) {
  if (forceFull || suite === 'full' || suite === 'native') return true;
  if (eventName === 'workflow_dispatch' && (suite === 'docs' || suite === 'frontend')) return false;
  if (!Array.isArray(changedPaths) || changedPaths.some((path) => !isComparisonPath(path))) return true;
  return changedPaths.some((path) => path === 'contracts/web-sdk.json'
    || path.startsWith('tests/fixtures/native-dev-broker/')
    || path.startsWith('crates/tiktools-desktop/src/plugin_webview/')
    || path.startsWith('crates/tiktools-desktop/src/window/smoke/')
    || [
      'crates/tiktools-core/src/plugin_ui_resources.rs',
      'package.json',
      'bun.lock',
      'crates/tiktools-desktop/src/webview.rs',
      'crates/tiktools-desktop/src/window/lifecycle/main_webview.rs',
      'crates/tiktools-desktop/src/window/smoke.rs',
      'scripts/ci/check-plugin-ui-host-resources.ts',
      'scripts/build/build-plugin-ui-host-resources.ts',
      'scripts/build-plugin-ui-host-resources.ts',
      'scripts/ci/forge-windows-pilot.ps1',
      'scripts/forge-windows-pilot.ps1',
      'scripts/ci/install-windows-mold.ps1',
    ].includes(path));
}

/** Unknown paths and failed comparisons run every existing gate. Native suites
 * remain complete and serial; only changes with known focused coverage can omit them. */
export function scopeForPaths(paths) {
  const scope = emptyScope();
  const affected = new Set();
  for (const path of paths) {
    if (!isComparisonPath(path)) return fullScope();
    if (path === 'src/shared/json.ts') scope.docs = true;
    if (/^(contracts\/|scripts\/(build\/(generate-site-artifacts|assemble-app-site|regenerate-control)|lib\/(site-artifacts|control-contract)))/.test(path)) { scope.docs = true; continue; }
    if (/^src\/web\/(demo|features\/guided-help|shared\/(i18n|api)|entities\/rule-template)\//.test(path)) scope.docs = true;
    if (/^(README|CONTRIBUTING|CHANGELOG|LICENSE)(\.[^/]*)?$/.test(path)
        || repositoryDocumentationPaths.has(path)) continue;
    // The demo/api publication workflow has its own checks; the Forge workflow is manual-only.
    if (path === '.github/workflows/demo-publish.yml') { scope.docs = true; continue; }
    if (path === '.github/workflows/forge.yml') continue;
    // The selector runs the publisher's focused tests regardless of scope (#410).
    if (path === '.github/workflows/control-api-release.yml' || path === 'tests/shell/control-api-release.test.mjs') continue;
    if (path === 'tests/shell/verify-live-feed.sh') continue; // Covered in the selector job.
    if (path === 'scripts/ci/audit-upstream-urls.ts' || path === 'scripts/audit-upstream-urls.ts') continue; // Executed unconditionally in the selector job.
    if (path === 'scripts/lib/site-tasks.ts') {
      scope.docs = true;
      scope.frontend = true;
      continue;
    }
    if (fullScopeTestPaths.has(path)) return fullScope();
    if (/^(tests\/shared\/.+\.ts|scripts\/(?:lint-custom|ci\/lint-custom)\.ts|scripts\/(lib\/import-aliases|tools\/record-intro)\.ts)$/.test(path)
        || /^(src\/web\/|src\/widgets\/|src\/shared\/|src\/plugin-ui\/|tests\/(e2e|unit|bun)\/|tests\/demo-browser\/.+\.spec\.ts$)/.test(path)
        || /^(vite(?:\.[\w-]+)?\.config\.ts|vitest(?:\.[\w-]+)?\.config\.ts|playwright(?:\.[\w-]+)?\.config\.ts|tsconfig(?:\.[\w-]+)?\.json)$/.test(path)) {
      scope.frontend = true;
      continue;
    }
    const crate = path.match(/^(crates\/[^/]+)\/(.+)$/);
    // Rust sources are covered by the reverse graph. Other crate files can
    // contain shared frontend resources, fixtures or manifest/build inputs.
    if (crate && Object.hasOwn(rustMap, crate[1]) && crate[2].endsWith('.rs')) {
      if (!standaloneRustTest(path)) scope.docs = true;
      // The frontend locale contract reads this native message catalog.
      if (path === 'crates/tiktools-core/src/services/catalog.rs') scope.frontend = true;
      for (const name of rustMap[crate[1]]) affected.add(name);
      continue;
    }
    return fullScope();
  }
  if (affected.size) {
    scope.rust = true;
    scope.rustVariants = affected.has('tiktools-cli');
    scope.desktop = affected.has('tiktools-desktop');
    // MSRV explicitly tests CLI and client as well as checking the desktop.
    scope.msrv = scope.desktop || scope.rustVariants;
    scope.rustCrates = [...affected].sort().join(',');
  }
  return scope;
}

export function eventComparison(eventName, event, testedSha) {
  // GitHub tests the synthetic merge. Comparing with the contributor's
  // branch tip also counts unrelated changes that landed on the base (#212).
  if (eventName === 'pull_request') return { base: event.pull_request?.base?.sha, head: testedSha };
  if (eventName === 'push') return { base: event.before, head: event.after };
  return null;
}

export function selectScope({ eventName, forceFull = false, suite, changedPaths }) {
  if (forceFull || suite === 'full') return fullScope();
  if (eventName === 'workflow_dispatch') {
    if (suite === 'docs') return { ...emptyScope(), docs: true };
    if (suite === 'frontend') return { ...emptyScope(), frontend: true };
    if (suite === 'native') return { ...fullScope(), docs: false, frontend: false };
    return fullScope();
  }
  return Array.isArray(changedPaths) && changedPaths.length > 0 ? scopeForPaths(changedPaths) : fullScope();
}

function comparePaths(comparison) {
  const sha = /^[a-f0-9]{40}$/;
  if (!comparison || !sha.test(comparison.base ?? '') || !sha.test(comparison.head ?? '')
      || /^0+$/.test(comparison.base)) return undefined;
  for (const revision of [comparison.base, comparison.head]) {
    if (runSync('git', ['cat-file', '-e', `${revision}^{commit}`]).status !== 0) {
      // Checkout is shallow. Fetch only a missing comparison commit, never the
      // whole history. Failure falls back to the complete gate set.
      if (runSync('git', ['fetch', '--no-tags', '--depth=1', 'origin', revision], { timeout: 30_000, stdio: 'ignore' }).status !== 0) return undefined;
    }
  }
  const result = runSync('git', ['diff', '--name-only', '--no-renames', '-z', comparison.base, comparison.head], { timeout: 30_000, maxBuffer: 16 * 1024 * 1024 });
  return result.status === 0 ? result.stdout.split('\0').filter(Boolean) : undefined;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const eventName = process.env.GITHUB_EVENT_NAME;
  const event = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8'));
  const changedPaths = comparePaths(eventComparison(eventName, event, process.env.GITHUB_SHA));
  const selection = { eventName, forceFull: process.env.CI_FORCE_FULL === 'true', suite: process.env.CI_SUITE, changedPaths };
  const outputs = {
    rustCrates: '',
    ...selectScope(selection),
    checkLiveFeed: shouldCheckLiveFeed(selection),
    checkDemo: shouldCheckDemo(selection),
    checkNativeDevBroker: shouldCheckNativeDevBroker(selection),
  };
  if (changedPaths && !selection.forceFull && selection.suite === 'auto') {
    const sha = process.env.GITHUB_SHA;
    const merge = checkout(sha);
    const proof = proofFor(merge, outputs);
    if (eventName === 'pull_request' && merge && merge.head === event.pull_request.head.sha &&
        merge.base === event.pull_request.base.sha) outputs.proof = proof;
    if (eventName === 'push' && (outputs.rust || outputs.frontend || outputs.desktop || outputs.msrv)) {
      const run = verifiedRun({
        event, sha, merge, proof,
        report: (reason) => console.log(`Retaining selected CI checks: ${reason}`),
      });
      if (run) {
        // Keep the docs release-snapshot check and all selector checks fresh.
        Object.assign(outputs, { frontend: false, rust: false, rustVariants: false, msrv: false, desktop: false });
        console.log(`Reusing validated merge from https://github.com/RemakeLive/remakelive-studio/actions/runs/${run}`);
      }
    }
  }
  const output = Object.entries(outputs).map(([key, value]) => `${key}=${value}`).join('\n') + '\n';
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, output);
  console.log(output.trim());
  console.log(changedPaths ? `Compared ${changedPaths.length} changed paths.` : 'No Git comparison; applied the explicit manual/reusable policy or full fallback.');
}
