/** Local acceptance runner for the checked-in test UI. Never opens installed packages. */
import { enumOption, parseCliArgs } from '../lib/cli-args.ts';
import { createProcessRunner, forwardTerminationSignals } from '../lib/process-runner.ts';
import { fileURLToPath } from 'node:url';

const args = parseCliArgs(process.argv.slice(2), { values: ['--mode'], flags: ['--help', '--headed'] });
const usage = 'Usage: bun scripts/task.ts plugin-ui-lab [--mode=both|iframe|integrated] [--headed]';
if (args.flags.has('--help')) {
  console.log(usage);
  process.exit(0);
}
const mode = enumOption(args, '--mode', 'both', ['both', 'iframe', 'integrated']);
const filters = {
  both: 'renders the isolated view|runs real browser APIs',
  iframe: 'renders the isolated view',
  integrated: 'runs real browser APIs',
} as const;
const runner = createProcessRunner({ cwd: fileURLToPath(new URL('../..', import.meta.url)) });
forwardTerminationSignals(runner);
await runner.run([
  process.execPath, 'x', '--no-install', 'playwright', 'test',
  '-c', 'tests/host-view/local-cutover.config.ts', '--grep', filters[mode],
  ...(args.flags.has('--headed') ? ['--headed'] : []),
]);
