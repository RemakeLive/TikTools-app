// Aggregate complete, successful first attempts from rust-lane-report inputs.
// Keep step names separate across workflow changes. Missing steps cost no samples.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { laneReport } from './rust-lane-report.mjs';

export function distribution(values) {
  const sorted = [...values].sort((a, b) => a - b);
  if (!sorted.length) throw new Error('No measurements');
  const rank = percent => sorted[Math.ceil(sorted.length * percent / 100) - 1];
  return { count: sorted.length, p50: rank(50), p95: rank(95), p99: rank(99), max: sorted.at(-1) };
}

export function laneWindow(pages) {
  const runs = new Set();
  const steps = new Map();
  const reports = pages.map(page => {
    const report = laneReport(page);
    if (!Number.isSafeInteger(report.run) || report.attempt !== 1 || runs.has(report.run)) {
      throw new Error('Expected distinct first attempts');
    }
    runs.add(report.run);
    for (const [name, lane] of Object.entries(report.lanes)) {
      const seen = new Set();
      for (const step of lane.steps) {
        const key = name + ' / ' + step.name;
        if (seen.has(key)) throw new Error('Ambiguous step ' + key);
        seen.add(key);
        if (!steps.has(key)) steps.set(key, []);
        steps.get(key).push(step.seconds);
      }
    }
    return report;
  });
  const check = distribution(reports.map(report => report.requiredCheckSeconds));
  return {
    runs: [...runs], check,
    runnerSeconds: distribution(reports.map(report => report.runnerSeconds)),
    alerts: reports.filter(report => report.requiredCheckSeconds >= 1800).map(report => report.run),
    lanes: Object.fromEntries(Object.keys(reports[0].lanes).map(name =>
      [name, distribution(reports.map(report => report.lanes[name].seconds))])),
    steps: Object.fromEntries([...steps].map(([name, values]) => [name, distribution(values)])),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const pages = process.argv.slice(2).map(path => JSON.parse(readFileSync(path, 'utf8')));
  console.log(JSON.stringify(laneWindow(pages), null, 2));
}
