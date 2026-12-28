import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { buildSiteApi } from '../lib/site-artifacts.ts';
import { sourceCommit } from '../lib/git-tools.ts';

const root = resolve(import.meta.dirname, '../..');
const sha256 = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');

const contractFiles = ['control-api.json', 'cli-help.json', 'provenance.json'] as const;

/**
 * Publishes the data the remakelive-studio-site repo consumes, under api/v1/:
 * site-api.json (demo/tours/showcase/component APIs), the RPC/CLI
 * contracts and the automation event schema. The site pins copies of
 * these in its own repo; CI rebuilds them from the app sources.
 */
export async function generateSiteArtifacts(outputDirectory = resolve(root, 'dist/api')): Promise<string[]> {
  const apiDirectory = join(outputDirectory, 'v1');
  const contractsDirectory = join(apiDirectory, 'contracts');
  await mkdir(contractsDirectory, { recursive: true });
  const written: string[] = [];
  const write = async (path: string, bytes: Uint8Array | string) => {
    await writeFile(path, bytes);
    written.push(path);
  };

  const siteApi = await buildSiteApi(root);
  await write(join(apiDirectory, 'site-api.json'), `${JSON.stringify(siteApi, null, 2)}\n`);
  for (const file of contractFiles) {
    await write(join(contractsDirectory, file), await readFile(resolve(root, 'contracts', file)));
  }
  const eventSchema = await readFile(resolve(root, 'src/automation/contracts/generated/automation-events.schema.json'));
  await write(join(contractsDirectory, 'automation-events.schema.json'), eventSchema);

  const hashes: Record<string, string> = {};
  for (const path of written) {
    const relative = path.slice(outputDirectory.length + 1).replaceAll('\\', '/');
    hashes[relative] = sha256(await readFile(path));
  }
  let commit = 'unknown';
  try {
    commit = sourceCommit(root);
  } catch { /* generated outside a checkout (tests) — provenance records it as unknown */ }
  await write(
    join(apiDirectory, 'provenance.json'),
    `${JSON.stringify({ version: 1, generatedFrom: 'remakelive-studio', sourceCommit: commit, files: hashes }, null, 2)}\n`,
  );
  return written;
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  let outputDirectory = resolve(root, 'dist/api');
  for (let index = 0; index < args.length; index += 1) {
    if (args[index] === '--output' && args[index + 1]) {
      outputDirectory = resolve(args[++index]!);
    } else {
      throw new Error('usage: bun scripts/build/generate-site-artifacts.ts [--output dist/api]');
    }
  }
  const written = await generateSiteArtifacts(outputDirectory);
  console.log(`Generated ${written.length} site artifact files in ${outputDirectory}.`);
}
