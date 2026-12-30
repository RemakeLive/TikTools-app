import { execFileSync } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { sourceCommit } from '../lib/git-tools.ts';
import { withTemporaryDirectory } from '../lib/fs-artifacts.ts';
import { parseCliArgs, requiredOption } from '../lib/cli-args.ts';
import { resolve, join } from 'node:path';
import { contractSources, digest } from '../lib/control-contract.ts';

const root = resolve(import.meta.dirname, '../..');
const args = parseCliArgs(process.argv.slice(2), { values: ['--binary'] });
const binary = args.values.has('--binary') ? requiredOption(args, '--binary') : undefined;
await withTemporaryDirectory('tiktools-docs-schema-', async (profile) => {
  if (!binary) {
    execFileSync('bun', ['scripts/task.ts', 'rust', 'build', '--locked', '-p', 'tiktools-cli', '--bin', 'tiktools', '--features', 'control-reference'], { cwd: root, stdio: 'inherit' });
  }
  const executable = binary ? resolve(binary) : resolve(root, 'target/debug', process.platform === 'win32' ? 'tiktools.exe' : 'tiktools');
  const schema = execFileSync(executable, ['--standalone', '--json', 'api', 'discover'], {
    cwd: root,
    env: { ...process.env, XDG_DATA_HOME: join(profile, 'data'), XDG_CONFIG_HOME: join(profile, 'config'), APPDATA: join(profile, 'roaming'), LOCALAPPDATA: join(profile, 'local') },
    maxBuffer: 16 * 1024 * 1024,
  });
  const value = JSON.parse(schema.toString()) as { methods?: unknown[] };
  if (!Array.isArray(value.methods) || !value.methods.length) throw new Error('Missing discovered RPC methods.');
  await writeFile(resolve(root, 'contracts/control-api.json'), schema);
  const help = execFileSync(executable, ['help', '--json'], { cwd: root, maxBuffer: 16 * 1024 * 1024 });
  const registry = JSON.parse(help.toString()) as { schema?: number; commands?: unknown[] };
  if (registry.schema !== 1) throw new Error(`Unsupported CLI help schema version: ${registry.schema}`);
  if (!Array.isArray(registry.commands) || registry.commands.length < 18) throw new Error('CLI help contract misses feature-gated domains; build with --features local-web.');
  await writeFile(resolve(root, 'contracts/cli-help.json'), help);
  await writeFile(resolve(root, 'contracts/provenance.json'), JSON.stringify({
    version: 1,
    sourceCommit: sourceCommit(root),
    generator: 'tiktools --standalone --json api discover',
    schemaSha256: digest(schema),
    cliHelpSha256: digest(help),
    sources: await contractSources(),
  }, null, 2) + '\n');
});
