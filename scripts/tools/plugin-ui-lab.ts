/** Local acceptance runner for the checked-in test UI. Never opens installed packages. */
import { createProcessRunner, forwardTerminationSignals } from '../lib/process-runner.ts';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const usage = 'Usage: bun scripts/task.ts plugin-ui-lab [--mode=both|iframe|integrated] [--headed]';
if (args.includes('--help')) {
  console.log(usage);
  process.exit(0);
}
const selectors = args.filter(arg => arg.startsWith('--mode='));
if (selectors.length > 1 || args.some(arg => arg !== '--headed' && !arg.startsWith('--mode='))) {
  throw new Error(usage);
}
const mode = selectors[0]?.slice('--mode='.length) ?? 'both';
const filters = {
  both: 'renders the isolated view|runs real browser APIs',
  iframe: 'renders the isolated view',
  integrated: 'runs real browser APIs',
} as const;
if (mode !== 'both' && mode !== 'iframe' && mode !== 'integrated') throw new Error(usage);
const runner = createProcessRunner({ cwd: fileURLToPath(new URL('../..', import.meta.url)) });
forwardTerminationSignals(runner);
await runner.run([
  process.execPath, 'x', '--no-install', 'playwright', 'test',
  '-c', 'tests/host-view/local-cutover.config.ts', '--grep', filters[mode],
  ...(args.includes('--headed') ? ['--headed'] : []),
]);
