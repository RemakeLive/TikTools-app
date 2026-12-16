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

// Browser-lane argv (workers, outDir, snapshot mode) is asserted from the
// stub's recorded argv in frontend-ci-execution.test.ts.

test('app CI leaves catalog checkouts and example compilation to explicit commands', () => {
  assert.doesNotMatch(workflow, /plugins-example-tiktools|TIKTOOLS_PLUGINS_REPO|sync-plugin-fixtures|--devkit-path/u);
  assert.doesNotMatch(read('scripts/task.ts'), /sync-plugin-fixtures/u);
  assert.doesNotMatch(read('playwright.config.ts'), /catalog-frame|manual\/catalog/u);
});
