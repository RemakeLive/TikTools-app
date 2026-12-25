import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { requireSelectedChecks } from '../../../scripts/ci/ci-result.mjs';
import { fullScope, scopeForPaths, selectScope } from '../../../scripts/ci/ci-scope.mjs';

function dependencyResults(scope = fullScope()) {
  const outputs = {};
  const jobs = { changes: { result: 'success', outputs } };
  for (const [name, selected] of Object.entries(scope)) {
    outputs[name] = String(selected);
    if (typeof selected === 'boolean' && name !== 'rustVariants') jobs[name] = { result: selected ? 'success' : 'skipped' };
  }
  jobs['frontend-checks'] = { ...jobs.frontend };
  jobs['frontend-report'] = { ...jobs.frontend };
  jobs.rust = { result: scope.rust || scope.rustVariants || scope.desktop ? 'success' : 'skipped' };
  return jobs;
}

test('accepts full, docs-only and explicitly selected CI plans', () => {
  const docs = scopeForPaths(['contracts/control-api.json']);
  assert.doesNotThrow(() => requireSelectedChecks(dependencyResults(docs)));
  assert.doesNotThrow(() => requireSelectedChecks(dependencyResults()));
  for (const suite of ['docs', 'frontend', 'native', 'full']) {
    const scope = selectScope({ eventName: 'workflow_dispatch', suite });
    assert.doesNotThrow(() => requireSelectedChecks(dependencyResults(scope)));
  }
});

test('accepts the frontend-only plan for the update verifier tests and rejects a skipped frontend job', () => {
  const scope = scopeForPaths([
    'tests/bun/scripts/generate-update-manifest.test.ts',
    'tests/bun/scripts/update-verifier-laziness.test.ts',
  ]);
  assert.doesNotThrow(() => requireSelectedChecks(dependencyResults(scope)));
  const jobs = dependencyResults(scope);
  jobs.frontend.result = 'skipped';
  assert.throws(() => requireSelectedChecks(jobs), /frontend: expected success/);
});

test('a selected frontend plan requires successful unit checks and report merging', () => {
  for (const lane of ['frontend-checks', 'frontend-report']) {
    for (const state of ['failure', 'skipped', 'cancelled']) {
      const jobs = dependencyResults(scopeForPaths(['tests/unit/web/page.test.ts']));
      jobs[lane].result = state;
      assert.throws(() => requireSelectedChecks(jobs), new RegExp(`${lane}: expected success`));
    }
  }
});

test('every Linux trigger requires the unified job, independently of the Windows lane', () => {
  for (const flag of ['rust', 'rustVariants', 'desktop']) {
    const flags = Object.fromEntries(Object.keys(fullScope()).map(key => [key, key === flag]));
    const jobs = dependencyResults(flags);
    assert.doesNotThrow(() => requireSelectedChecks(jobs), flag);
    jobs.rust.result = 'skipped';
    assert.throws(() => requireSelectedChecks(jobs), /rust: expected success/, flag);
  }
});

test('fails when a selected native job is skipped, failed, cancelled or absent', () => {
  for (const lane of ['rust', 'msrv', 'desktop']) {
    for (const state of ['skipped', 'failure', 'cancelled', undefined]) {
      const jobs = dependencyResults();
      if (state) jobs[lane].result = state;
      else delete jobs[lane];
      assert.throws(() => requireSelectedChecks(jobs), new RegExp(`${lane}: expected success`));
    }
  }
});

test('fails when a selected native matrix lane is unsuccessful', () => {
  for (const result of ['failure', 'cancelled', 'skipped']) {
    const jobs = dependencyResults();
    jobs.desktop.result = result;
    assert.throws(() => requireSelectedChecks(jobs), /desktop: expected success/);
  }
});

test('rejects unexpected execution of an unselected job', () => {
  const jobs = dependencyResults(scopeForPaths(['contracts/control-api.json']));
  jobs.rust.result = 'success';
  assert.throws(() => requireSelectedChecks(jobs), /rust: expected skipped, got success/);
});

test('fails closed when selector results or outputs are invalid', () => {
  const jobs = dependencyResults();
  jobs.changes.result = 'failure';
  assert.throws(() => requireSelectedChecks(jobs), /changes: expected success/);
  jobs.changes.result = 'success';
  for (const output of [undefined, '', 'yes', true]) {
    for (const flag of ['rust', 'rustVariants', 'desktop']) {
      jobs.changes.outputs = { ...dependencyResults().changes.outputs, [flag]: output };
      assert.throws(() => requireSelectedChecks(jobs), new RegExp(`invalid selection output ${flag}`));
    }
  }
});

test('unexpected dependencies cannot silently bypass the gate', () => {
  const jobs = dependencyResults();
  jobs.newLane = { result: 'skipped' };
  assert.throws(() => requireSelectedChecks(jobs), /Unexpected CI dependency: newLane/);
});

test('the workflow preserves the required check and runs the tested entry point', () => {
  const workflow = readFileSync('.github/workflows/ci.yml', 'utf8');
  const gate = workflow.split('\n  result:\n')[1];
  assert.ok(gate.includes("inputs.suite == 'forge-pilot' && 'Not a required CI run' ||"));
  assert.ok(gate.includes("(github.event_name != 'workflow_dispatch' || inputs.suite != 'forge-pilot') &&"));
  assert.match(gate, /name: >-\s+\$\{\{[\s\S]*&& 'CI checks' \|\| 'Ignore unrelated label'/);
  assert.match(gate, /if: >-\s+always\(\) &&/);
  assert.match(gate, /!contains\(github.event.pull_request.labels\.\*\.name, 'run-ci'\)[\s\S]*?exit 1/);
  assert.match(gate, /RESULTS: \$\{\{ toJSON\(needs\) \}\}/);
  assert.match(gate, /run: node scripts\/ci\/ci-result\.mjs/);
  assert.ok(workflow.includes('tests/bun/scripts/ci-result.test.mjs'));
  const jobs = dependencyResults();
  jobs.rust.result = 'skipped';
  const result = spawnSync(process.execPath, ['scripts/ci/ci-result.mjs'], {
    env: { ...process.env, RESULTS: JSON.stringify(jobs) }, encoding: 'utf8',
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /rust: expected success, got skipped/);
});
