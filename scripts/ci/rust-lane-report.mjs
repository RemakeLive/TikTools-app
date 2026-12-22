// Read a single run's latest-attempt Actions jobs response. No network access.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

function duration(start, end) {
  const seconds = (Date.parse(end) - Date.parse(start)) / 1000;
  if (!Number.isFinite(seconds) || seconds < 0) throw new Error('Invalid job timing');
  return seconds;
}

export function laneReport({ jobs, total_count: count }) {
  if (count !== jobs.length || !jobs.length) throw new Error('Expected one complete jobs page');
  const [first] = jobs;
  if (jobs.some(job => job.run_id !== first.run_id || job.run_attempt !== first.run_attempt)) {
    throw new Error('Do not pool workflow attempts');
  }
  const selected = jobs.filter(job => job.conclusion !== 'skipped');
  if (selected.some(job => job.conclusion !== 'success')) throw new Error('Expected a completed green run');
  const lanes = {};
  for (const name of ['Linux Rust and desktop (Forge)', 'desktop (windows-latest)', 'msrv', 'CI checks']) {
    const matches = selected.filter(job => job.name === name);
    if (matches.length !== 1) throw new Error('Expected one successful job for ' + name);
    const [job] = matches;
    lanes[name] = {
      seconds: duration(job.started_at, job.completed_at),
      steps: job.steps.filter(step => step.conclusion === 'success').map(step => ({
        name: step.name, seconds: duration(step.started_at, step.completed_at),
      })),
    };
  }
  const start = Math.min(...selected.map(job => Date.parse(job.started_at)));
  const check = selected.find(job => job.name === 'CI checks');
  return {
    run: first.run_id, attempt: first.run_attempt,
    requiredCheckSeconds: duration(new Date(start), check.completed_at),
    runnerSeconds: selected.reduce((sum, job) => sum + duration(job.started_at, job.completed_at), 0),
    lanes,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(JSON.stringify(laneReport(JSON.parse(readFileSync(0, 'utf8'))), null, 2));
}
