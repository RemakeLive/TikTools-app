import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { normalizeVersion, readWorkspaceVersion } from './bump-version.ts';
import { registryPackageCrates, sha256Artifact } from '../lib/release-assets.ts';

const root = resolve(import.meta.dirname, '../..');

function cargo(...args: string[]): void {
  execFileSync('cargo', args, { cwd: root, stdio: 'inherit' });
}

/** The sparse index records an immutable checksum for every published version. */
export async function publishedChecksum(name: string, version: string, request: (url: string) => Promise<Response> = fetch): Promise<string | undefined> {
  const prefix = `${name.slice(0, 2)}/${name.slice(2, 4)}`;
  const response = await request(`https://index.crates.io/${prefix}/${name}`);
  if (response.status === 404) return undefined;
  if (!response.ok) throw new Error(`Registry lookup failed for ${name}: ${response.status}`);
  for (const line of (await response.text()).trim().split('\n')) {
    const entry: unknown = JSON.parse(line);
    if (entry && typeof entry === 'object' && 'vers' in entry && entry.vers === version) {
      if (!('cksum' in entry) || typeof entry.cksum !== 'string' || !/^[a-f0-9]{64}$/.test(entry.cksum)) {
        throw new Error(`Invalid registry checksum for ${name} ${version}`);
      }
      return entry.cksum;
    }
  }
  return undefined;
}

async function main(): Promise<void> {
  const directory = process.argv[2];
  const tag = process.env.RELEASE_TAG;
  if (process.argv.length !== 3 || !directory || !tag?.startsWith('v') || !process.env.CARGO_REGISTRY_TOKEN) {
    throw new Error('Registry publication requires a verified artifact directory, RELEASE_TAG and CARGO_REGISTRY_TOKEN');
  }
  const version = normalizeVersion(tag);
  if (version.split('+', 1)[0]?.includes('-')) throw new Error('Only stable application releases may publish crates');
  if (version !== readWorkspaceVersion(await readFile(join(root, 'Cargo.toml'), 'utf8'))) {
    throw new Error('Release tag and workspace version differ');
  }

  const packages: string[] = [];
  for (const name of registryPackageCrates) {
    const artifact = `${name}-${version}.crate`;
    const checksum = await sha256Artifact(resolve(directory, artifact));
    const existing = await publishedChecksum(name, version);
    if (existing !== undefined) {
      if (existing !== checksum) throw new Error(`Registry archive differs from release artifact: ${name} ${version}`);
      console.log(`Already published and verified: ${name} ${version}`);
      continue;
    }
    // cargo publish --dry-run uses a temporary archive, while cargo package
    // exposes the verified archive at the stable target/package path.
    cargo('package', '--locked', '-p', name);
    if (await sha256Artifact(join(root, 'target', 'package', artifact)) !== checksum) {
      throw new Error(`Packaged archive differs from release artifact: ${artifact}`);
    }
    cargo('publish', '--dry-run', '--locked', '-p', name);
    packages.push(name);
  }
  // No crate depends on the other; verify all pending packages before uploading either.
  for (const name of packages) {
    cargo('publish', '--locked', '-p', name);
  }
}

if (import.meta.main) await main();
