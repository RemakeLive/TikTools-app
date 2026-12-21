import { execFileSync } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve, join } from 'node:path';
import { contractSources, digest } from './control-contract.ts';
const root = resolve(import.meta.dirname, '../..');
const args = process.argv.slice(2);
if (args.length !== 0 && (args.length !== 2 || args[0] !== '--binary' || !args[1])) {
  throw new Error('usage: bun docs/scripts/regenerate-control.ts [--binary path-to-tiktools]');
}
const profile = await mkdtemp(join(tmpdir(), 'tiktools-docs-schema-'));
try {
  if (!args.length) execFileSync('cargo', ['build', '--locked', '-p', 'tiktools-cli', '--bin', 'tiktools', '--features', 'local-web,serde_json/preserve_order'], { cwd: root, stdio: 'inherit' });
  const executable = args[1] ? resolve(args[1]) : resolve(root, 'target/debug', process.platform === 'win32' ? 'tiktools.exe' : 'tiktools');
  const schema = execFileSync(executable, ['--standalone', '--json', 'api', 'discover'], { cwd: root, env: { ...process.env, XDG_DATA_HOME: join(profile, 'data'), XDG_CONFIG_HOME: join(profile, 'config'), APPDATA: join(profile, 'roaming'), LOCALAPPDATA: join(profile, 'local') }, maxBuffer: 16 * 1024 * 1024 });
  const value = JSON.parse(schema.toString()) as { methods?: unknown[] };
  if (!Array.isArray(value.methods) || !value.methods.length) throw new Error('Missing discovered RPC methods.');
  await writeFile(resolve(root, 'docs/contracts/control-api.json'), schema);
  // The CLI command registry is offline help output; the binary must carry
  // local-web so feature-gated domains (cloud/publisher/web) are complete.
  const help = execFileSync(executable, ['help', '--json'], { cwd: root, maxBuffer: 16 * 1024 * 1024 });
  const registry = JSON.parse(help.toString()) as { schema?: number; commands?: unknown[] };
  if (registry.schema !== 1) throw new Error(`Unsupported CLI help schema version: ${registry.schema}`);
  if (!Array.isArray(registry.commands) || registry.commands.length < 18) throw new Error('CLI help contract misses feature-gated domains; build with --features local-web.');
  await writeFile(resolve(root, 'docs/contracts/cli-help.json'), help);
  await writeFile(resolve(root, 'docs/contracts/provenance.json'), JSON.stringify({ version: 1, sourceCommit: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim(), generator: 'tiktools --standalone --json api discover', schemaSha256: digest(schema), cliHelpSha256: digest(help), sources: await contractSources() }, null, 2) + '\n');
  execFileSync(process.execPath, ['docs/scripts/generate-references.ts'], { cwd: root, stdio: 'inherit' });
} finally { await rm(profile, { recursive: true, force: true }); }
