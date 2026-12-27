import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { eventCatalogSource, migrationCatalogSource, readEventCatalog, v1EventProfiles } from '../lib/contracts/catalog.ts';
import { registrySources } from '../lib/contracts/registry.ts';
import {
  generatedIndexSource,
  generatedJsonValueSource,
  generatedTypeSource,
  isRecord,
  type JsonRecord,
} from '../lib/contracts/schema.ts';

const repositoryRoot = resolve(import.meta.dir, '../..');
const generatedDirectory = resolve(repositoryRoot, 'src/automation/contracts/generated');
const schemaPath = join(generatedDirectory, 'automation-events.schema.json');
const checkMode = process.argv.includes('--check');

async function runSchemaGenerator(output: string): Promise<unknown> {
  const child = Bun.spawn([
    'node', resolve(repositoryRoot, 'scripts', 'build', 'cargo-with-linker.mjs'),
    ...(process.env.TIKTOOLS_CI_FORGE === '1' ? ['--forge'] : []),
    'run', '-q', '-p', 'tiktools-contracts', '--bin', 'generate-contracts', '--locked', '--', output, '--v1-inputs',
  ], { cwd: repositoryRoot, stdout: 'pipe', stderr: 'pipe' });
  const [exitCode, stdout, stderr] = await Promise.all([
    child.exited,
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
  ]);
  if (exitCode !== 0) throw new Error(`Rust contract generation failed.\n${stdout}\n${stderr}`);
  if (stderr.trim()) console.error(stderr.trim());
  return JSON.parse(stdout);
}

async function main(): Promise<void> {
  await mkdir(generatedDirectory, { recursive: true });
  let temporaryDirectory: string | undefined;
  const outputSchemaPath = checkMode
    ? (temporaryDirectory = await mkdtemp(join(tmpdir(), 'tiktools-contracts-')), join(temporaryDirectory, 'automation-events.schema.json'))
    : schemaPath;
  const historical = await runSchemaGenerator(outputSchemaPath);
  const schema = JSON.parse(await readFile(outputSchemaPath, 'utf8')) as JsonRecord;
  const defs = isRecord(schema.$defs) ? schema.$defs : {};
  const names = Object.keys(defs).sort();
  const catalog = readEventCatalog(schema, historical);
  const profiles = v1EventProfiles(catalog);
  const registry = registrySources(schema, profiles);
  const outputs = new Map<string, string>([
    ['automation-events.schema.json', `${JSON.stringify(schema, null, 2)}\n`],
    ['json-value.ts', generatedJsonValueSource()],
    ['automation-events.ts', generatedTypeSource(schema)],
    ['index.ts', generatedIndexSource(names)],
    ['event-catalog.generated.ts', eventCatalogSource(catalog, profiles)],
    ['event-fields.generated.ts', registry.fields],
    ['event-registry.generated.ts', registry.registry],
    ['../migrations/v1/catalog.generated.ts', migrationCatalogSource(catalog)],
    ['../migrations/v1/registry.generated.ts', registry.historical],
  ]);

  const mismatches: string[] = [];
  for (const [file, contents] of outputs) {
    const target = join(generatedDirectory, file);
    if (checkMode) {
      let current = '';
      try { current = await readFile(target, 'utf8'); } catch { /* missing file is a mismatch */ }
      if (current !== contents) mismatches.push(file);
    } else {
      await mkdir(dirname(target), { recursive: true });
      await writeFile(target, contents, 'utf8');
    }
  }
  // Drop legacy outputs (per-definition re-export files) so stale checkouts
  // converge on the current generated files.
  if (!checkMode) {
    for (const entry of await readdir(generatedDirectory)) {
      if (!outputs.has(entry)) await rm(join(generatedDirectory, entry), { force: true });
    }
  } else {
    for (const entry of await readdir(generatedDirectory)) {
      if (!outputs.has(entry)) mismatches.push(entry);
    }
  }
  if (checkMode) {
    if (temporaryDirectory) await rm(temporaryDirectory, { recursive: true, force: true });
    if (mismatches.length) throw new Error(`Generated contract files are stale: ${mismatches.join(', ')}`);
    console.log('Contract generation check passed.');
  } else {
    console.log(`Generated ${outputs.size} automation contract files.`);
  }
}

await main();
