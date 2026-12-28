import assert from 'node:assert/strict';
import { test } from 'node:test';
import { proofFor, verifiedRun } from '../../../scripts/ci/ci-merge.mjs';
import { fullScope, scopeForPaths } from '../../../scripts/ci/ci-scope.mjs';

const selection = { ...fullScope(), checkLiveFeed: true, checkDemo: true, checkNativeDevBroker: false };

function fixture() {
  const repo = { full_name: 'RemakeLive/remakelive-studio' };
  const sha = 'a'.repeat(40);
  const merge = { base: 'b'.repeat(40), head: 'c'.repeat(40), tree: 'd'.repeat(40) };
  const event = { repository: repo, ref: 'refs/heads/remake', before: merge.base, after: sha, forced: false };
  const pr = {
    number: 321, merged_at: '2026-12-16T12:00:00Z', merge_commit_sha: sha,
    head: { sha: merge.head, repo }, base: { ref: 'remake', sha: merge.base },
  };
  const run = {
    id: 42, run_attempt: 2, head_sha: merge.head, head_repository: repo,
    path: '.github/workflows/ci.yml', event: 'pull_request', status: 'completed',
    conclusion: 'success', updated_at: '2026-12-16T11:59:00Z',
  };
  const step = { name: `Verified PR #321 ${proofFor(merge, selection)}`, conclusion: 'success' };
  const job = { name: 'CI checks', conclusion: 'success', steps: [step] };
  const data = new Map([
    [`commits/${sha}/pulls`, [pr]],
    [`actions/workflows/ci.yml/runs?event=pull_request&head_sha=${merge.head}&per_page=1`, { workflow_runs: [run] }],
    ['actions/runs/42/attempts/2/jobs?per_page=100', { jobs: [job] }],
  ]);
  const input = { event, sha, merge, proof: proofFor(merge, selection) };
  return { input, pr, run, job, step, api: (path) => data.get(path) };
}

test('only the successful required job of the tested PR attempt permits reuse', () => {
  const { input, api } = fixture();
  assert.match(input.proof, /^[0-9a-f]{64}$/);
  assert.equal(verifiedRun(input, api), 42);
  assert.equal(verifiedRun(input, () => { throw new Error('API unavailable'); }), null);
  assert.equal(verifiedRun(input, () => []), null);
});

test('reports bounded fallback reasons without leaking API failures', () => {
  const { input, api, step } = fixture();
  const reasons = [];
  input.report = (reason) => reasons.push(reason);
  assert.equal(verifiedRun(input, api), 42);
  step.name = 'Verified PR';
  assert.equal(verifiedRun(input, api), null);
  assert.equal(verifiedRun(input, () => { throw Object.assign(new Error('private response'), { status: 22 }); }), null);
  assert.deepEqual(reasons, ['merge-proof-not-found', 'associated-pulls-curl-22']);
});

for (const [reason, mutate] of Object.entries({
  'direct push': ({ input }) => { input.merge = null; },
  'force push': ({ input }) => { input.event.forced = true; },
  'another branch': ({ input }) => { input.event.ref = 'refs/heads/release'; },
  'multiple first-parent commits': ({ input }) => { input.event.before = 'f'.repeat(40); },
  'different PR': ({ pr }) => { pr.number++; },
  'different merge commit': ({ pr }) => { pr.merge_commit_sha = 'f'.repeat(40); },
  'fork': ({ pr }) => { pr.head.repo = { full_name: 'other/repo' }; },
  'stale base': ({ pr }) => { pr.base.sha = 'e'.repeat(40); },
  'other tree': ({ input }) => { input.proof = proofFor({ ...input.merge, tree: '0'.repeat(40) }, selection); },
  'changed Rust crate filter': ({ input }) => { input.proof = proofFor(input.merge, { ...selection, rustCrates: 'tiktools-cli' }); },
  'changed demo coverage': ({ input }) => { input.proof = proofFor(input.merge, { ...selection, checkDemo: false }); },
  'changed gates': ({ input }) => { input.proof = proofFor(input.merge, { ...selection, rust: false }); },
  'missing selection': ({ input }) => { input.proof = proofFor(input.merge, fullScope()); },
  'unrelated workflow': ({ run }) => { run.path = '.github/workflows/site.yml'; },
  'rerun after merge': ({ run }) => { run.updated_at = '2026-12-16T12:01:00Z'; },
  'failed run': ({ run }) => { run.conclusion = 'failure'; },
  'cancelled check': ({ job }) => { job.conclusion = 'cancelled'; },
  'ignored label': ({ job }) => { job.name = 'Ignore unrelated label'; },
  'skipped verification': ({ step }) => { step.conclusion = 'skipped'; },
  'unexpanded step name': ({ step }) => { step.name = 'Verified PR'; },
})) {
  test(`retains selected checks for ${reason}`, () => {
    const current = fixture();
    mutate(current);
    assert.equal(verifiedRun(current.input, current.api), null);
  });
}

test('web tests and site tooling skip native builds while mixed changes retain every gate', () => {
  for (const path of ['tests/unit/web/page.test.ts', 'tests/shared/index.ts', 'scripts/ci/lint-custom.ts', 'scripts/lib/site-tasks.ts']) {
    assert.deepEqual(scopeForPaths([path]), { ...scopeForPaths([]), frontend: true, docs: path === 'scripts/lib/site-tasks.ts' });
    for (const other of ['Cargo.lock', 'bun.lock', 'crates/core/src/lib.rs', 'unknown.ts']) {
      assert.deepEqual(scopeForPaths([path, other]), fullScope());
    }
  }
});
