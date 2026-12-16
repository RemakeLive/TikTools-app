import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = path => readFileSync(path, 'utf8');
const workflow = read('.github/workflows/ci.yml');
const sections = name => workflow.split(`\n  ${name}:\n`)[1]?.split(/\n  [\w-]+:\n/u)[0] ?? '';

test('only the frontend lane that depends on the selector omits the duplicate URL audit', () => {
  assert.match(sections('changes'), /run: bun scripts\/audit-upstream-urls\.ts/u);
  const frontend = sections('frontend');
  assert.match(frontend, /needs: changes/u);
  assert.match(frontend, /run: bun scripts\/frontend-ci\.ts --parallel/u);
  assert.doesNotMatch(frontend, /utilitycss-bin-forge|TIKTOOLS_UTILITYCSS_CACHE_BINARY/u);
  assert.match(frontend, /run: bun scripts\/task\.ts utility-css:check/u);
  assert.match(frontend, /uses: \.\/\.github\/actions\/web-assets/u);
  assert.match(sections('result'), /needs: \[[^\n]*\bfrontend\b/u);
});

test('browser CI uses a separate diagnostic build and all existing test suites', () => {
  const script = read('scripts/frontend-ci.ts');
  assert.match(script, /fastSuiteCommands\(\{ bun \}\)/u);
  assert.match(script, /Promise\.allSettled\(\[checks\(\), browser\(\)\]\)/u);
  assert.match(script, /if \(failures\.length\) process\.exitCode = 1/u);
  assert.match(script, /'frontend-lint-after-ci-selector' : 'frontend-lint'/u);
  assert.match(script, /'frontend-build', '--outDir', frontendE2eOutput/u);
  assert.match(read('scripts/lib/frontend-e2e-path.ts'), /playwright\/\.cache\/e2e-web/u);
  assert.match(script, /'e2e', 'test', '--workers=3', '--update-snapshots=none'/u);
  assert.doesNotMatch(script, /'--grep|continue-on-error|GITHUB_ACTIONS: 'true'/u);
});

test('app CI leaves catalog checkouts and example compilation to explicit commands', () => {
  assert.doesNotMatch(workflow, /plugins-example-tiktools|TIKTOOLS_PLUGINS_REPO|sync-plugin-fixtures|--devkit-path/u);
  assert.doesNotMatch(read('scripts/task.ts'), /sync-plugin-fixtures/u);
  assert.doesNotMatch(read('playwright.config.ts'), /catalog-frame|manual\/catalog/u);
});
