import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = path => readFileSync(path, 'utf8');
const workflow = read('.github/workflows/ci.yml');
const sections = name => workflow.split(`\n  ${name}:\n`)[1]?.split(/\n  [\w-]+:\n/u)[0] ?? '';

test('only the frontend lane that depends on the selector omits the duplicate URL audit', () => {
  assert.match(sections('changes'), /run: bun scripts\/ci\/audit-upstream-urls\.ts/u);
  const frontend = sections('frontend-checks');
  assert.match(frontend, /needs: changes/u);
  assert.match(frontend, /run: bun scripts\/ci\/frontend-ci\.ts --checks-only/u);
  assert.doesNotMatch(frontend, /utilitycss-bin-forge|TIKTOOLS_UTILITYCSS_CACHE_BINARY/u);
  assert.match(frontend, /run: bun scripts\/task\.ts utility-css:check/u);
  assert.match(frontend, /uses: \.\/\.github\/actions\/web-assets/u);
  assert.match(sections('result'), /needs: \[[^\n]*\bfrontend\b/u);
});

// Browser-lane argv (workers, outDir, snapshot mode) is asserted from the
// stub's recorded argv in frontend-ci-execution.test.ts. The pins below
// cover what that stubbed run cannot exercise: the serial-mode branch
// (the execution test always spawns --parallel), the shared-builder call
// site, and never fabricating GITHUB_ACTIONS for child runners.
test('frontend-ci keeps the shared builder call, serial selector branch and env integrity', () => {
  const script = read('scripts/ci/frontend-ci.ts');
  assert.match(script, /fastSuiteCommands\(\{ bun \}\)/u);
  assert.match(script, /'frontend-lint-after-ci-selector' : 'frontend-lint'/u);
  assert.doesNotMatch(script, /GITHUB_ACTIONS: 'true'/u);
});

test('app CI leaves catalog checkouts and example compilation to explicit commands', () => {
  assert.doesNotMatch(workflow, /plugins-example-tiktools|TIKTOOLS_PLUGINS_REPO|sync-plugin-fixtures|--devkit-path/u);
  assert.doesNotMatch(read('scripts/task.ts'), /sync-plugin-fixtures/u);
  assert.doesNotMatch(read('playwright.config.ts'), /catalog-frame|manual\/catalog/u);
});

test('frontend shards share the same scope and produce a merged report', () => {
  const frontend = sections('frontend');
  assert.match(frontend, /shard: \[1, 2, 3, 4\]/u);
  assert.match(frontend, /if: needs\.changes\.outputs\.frontend == 'true'/u);
  assert.match(frontend, /--browser-only --shard=/u);
  assert.doesNotMatch(frontend, /utility-css:check|--checks-only/u);
  assert.match(frontend, /name: app-e2e-blob-/u);
  const report = sections('frontend-report');
  assert.match(report, /needs: \[changes, frontend\]/u);
  assert.match(report, /playwright merge-reports --reporter html/u);
  assert.match(report, /name: app-e2e-html-report/u);
  assert.match(sections('result'), /needs: \[[^\n]*frontend-report/u);
});
