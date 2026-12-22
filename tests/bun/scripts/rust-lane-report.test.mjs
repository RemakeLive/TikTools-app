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

test('reports nearest ranks, excludes absent steps and flags checks at thirty minutes', async () => {
  const { laneWindow, distribution } = await import('../../../scripts/ci/rust-lane-window.mjs');
  const values = Array.from({ length: 100 }, (_, index) => 100 - index);
  assert.deepEqual(distribution(values), { count: 100, p50: 50, p95: 95, p99: 99, max: 100 });
  const slow = sample();
  for (const job of slow.jobs) job.run_id = 2;
  slow.jobs.at(-1).completed_at = '2026-01-02T00:30:00Z';
  slow.jobs[2].steps = [{ ...slow.jobs[2], name: 'restore' }];
  const result = laneWindow([sample(), slow]);
  assert.deepEqual(result.alerts, [2]);
  assert.equal(result.steps['msrv / restore'].count, 1);
  assert.equal(result.check.p95, 1800);
  assert.equal(result.runnerSeconds.max, 1980);
});

test('never counts the same workflow twice or pools retry jobs', async () => {
  const { laneWindow } = await import('../../../scripts/ci/rust-lane-window.mjs');
  const retry = sample();
  for (const job of retry.jobs) job.run_attempt = 2;
  assert.throws(() => laneWindow([sample(), sample()]), /distinct/);
  assert.throws(() => laneWindow([retry]), /first attempts/);
  assert.throws(() => laneWindow([]), /No measurements/);
});
