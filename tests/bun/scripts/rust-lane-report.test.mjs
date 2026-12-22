import assert from 'node:assert/strict';
import { test } from 'node:test';
import { laneReport } from '../../../scripts/ci/rust-lane-report.mjs';

function sample() {
  const jobs = ['Linux Rust and desktop (Forge)', 'desktop (windows-latest)', 'msrv', 'CI checks']
    .map(name => ({
      name, run_id: 1, run_attempt: 1, conclusion: 'success',
      started_at: '2026-01-02T00:00:00Z', completed_at: '2026-01-02T00:01:00Z',
      steps: [{ name: 'restore', conclusion: 'skipped' }],
    }));
  return { jobs, total_count: jobs.length };
}

test('separates parallel runner time from time to the required check and omits skipped cache steps', () => {
  const report = laneReport(sample());
  assert.equal(report.runnerSeconds, 240);
  assert.equal(report.requiredCheckSeconds, 60);
  assert.deepEqual(report.lanes.msrv.steps, []);
});

test('rejects partial samples, failed jobs, repeated attempts and invalid times', () => {
  const data = sample();
  assert.throws(() => laneReport({ ...data, total_count: 9 }), /complete/);
  for (const change of [{ conclusion: 'failure' }, { run_attempt: 2 }, { started_at: null }]) {
    const jobs = data.jobs.map(job => job.name === 'msrv' ? { ...job, ...change } : job);
    assert.throws(() => laneReport({ ...data, jobs }));
  }
});
