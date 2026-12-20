/** Bounded Linux CI frontend checks. Run serially for local verification. */
import { join } from 'node:path';
import { createProcessRunner, exitCodeForSignal, forwardTerminationSignals } from './lib/process-runner.ts';
import { frontendE2eOutput } from './lib/frontend-e2e-path.ts';
import { fastSuiteCommands } from './lib/test-runner.ts';

const root = join(import.meta.dir, '..');
const bun = process.execPath;
const args = process.argv.slice(2);
const parallel = args.includes('--parallel');
const browserOnly = args.includes('--browser-only');
const checksOnly = args.includes('--checks-only');
const shard = args.find(arg => arg.startsWith('--shard='))?.slice('--shard='.length);
if (args.length !== new Set(args).size || args.some(arg =>
  arg !== '--parallel' && arg !== '--browser-only' && arg !== '--checks-only' && !arg.startsWith('--shard=')
) || (Number(parallel) + Number(browserOnly) + Number(checksOnly) > 1) || (args.filter(arg => arg.startsWith('--shard=')).length > 1)) {
  throw new Error('usage: bun scripts/frontend-ci.ts [--parallel | --browser-only | --checks-only] [--shard=N/TOTAL]');
}
if (shard && checksOnly) throw new Error('Checks-only mode does not run a Playwright shard');
if (shard) {
  const [index, total] = shard.split('/').map(Number);
  if (!/^[1-9]\d*\/[1-9]\d*$/.test(shard) || index > total) throw new Error('Invalid Playwright shard');
}
if (args.some(arg => arg.startsWith('--shard=')) && !shard) throw new Error('Missing Playwright shard');
if ((parallel || browserOnly || checksOnly || shard) && (process.platform !== 'linux' || process.env.GITHUB_ACTIONS !== 'true')) {
  throw new Error('Use serial mode outside the GitHub Linux runner to avoid exhausting local memory.');
}
const checkRunner = createProcessRunner({ cwd: root });
const browserRunner = createProcessRunner({ cwd: root });
const buildRunner = createProcessRunner({
  cwd: root,
  env: { ...process.env, VITE_TIKTOOLS_DIAGNOSTICS: '1' },
});
const browserTestRunner = createProcessRunner({
  cwd: root,
  env: { ...process.env, TIKTOOLS_E2E_BUILT_APP: '1' },
});
const runners = [checkRunner, browserRunner, buildRunner, browserTestRunner];
const stopForwarding = forwardTerminationSignals({ cancel(signal) {
  for (const runner of runners) runner.cancel(signal);
} });

async function checks(): Promise<void> {
  // The hosted frontend job depends on the selector, which already runs the
  // exact URL audit. The developer entry point still runs it locally.
  await checkRunner.run([
    bun, 'scripts/task.ts', (parallel || checksOnly) ? 'frontend-lint-after-ci-selector' : 'frontend-lint',
  ]);
  // Compare the generic adapter probe with vue-tsc and the temporary mapper (#374).
  if (process.platform === 'linux' && process.arch === 'x64' && process.env.GITHUB_ACTIONS === 'true') {
    await checkRunner.run([bun, 'run', 'check:remake-ui']);
  }
  for (const command of fastSuiteCommands({ bun })) {
    // Leave a CPU for browser/Vite while running the larger web unit suite.
    // No test filter or change to test isolation.
    await checkRunner.run(parallel && command.includes('vitest')
      ? [...command, '--maxWorkers=2']
      : command);
  }
}

async function browser(): Promise<void> {
  if (process.env.GITHUB_ACTIONS === 'true') {
    await browserRunner.run([
      'bash', 'scripts/with-ubuntu-apt.sh', bun, 'x', '--no-install',
      'playwright', 'install', '--with-deps', '--only-shell', 'chromium',
    ]);
  }
  // Never reuse diagnostics output as dist/web: production must not expose
  // the test hooks. Keep the default developer Playwright path on Vite dev.
  await buildRunner.run([bun, 'scripts/task.ts', 'frontend-build', '--outDir', frontendE2eOutput]);
  await browserTestRunner.run([
    bun, 'scripts/task.ts', 'e2e', 'test', '--workers=3', '--update-snapshots=none',
    ...(shard ? [`--shard=${shard}`, '--reporter=blob'] : []),
  ]);
}

try {
  if (parallel) {
    const results = await Promise.allSettled([checks(), browser()]);
    const failures = results.flatMap(result => result.status === 'rejected' ? [result.reason] : []);
    for (const failure of failures) console.error(failure);
    if (failures.length) process.exitCode = 1;
  } else if (checksOnly) {
    await checks();
  } else if (browserOnly) {
    await browser();
  } else {
    await checks();
    await browser();
  }
} finally {
  stopForwarding();
  const signal = runners.find(runner => runner.cancelledBy)?.cancelledBy;
  if (signal) process.exitCode = exitCodeForSignal(signal);
}
