import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { lstat, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export const registryPackageCrates = ['tiktools-aggregation', 'tiktools-competitions'] as const;
export const documentedCrates = [...registryPackageCrates, 'tiktools-client', 'tiktools-contracts', 'tiktools-control-api'] as const;

export function backendReleaseAssetNames(version: string): string[] {
  return [
    ...registryPackageCrates.map(name => `${name}-${version}.crate`),
    `tiktools-sdk-${version}.tar.gz`,
    `tiktools-rust-docs-${version}.tar.gz`,
  ];
}

export function releaseAssetNames(version: string, backend: boolean): string[] {
  return [
    `TikTools-${version}-linux-x86_64.tar.gz`,
    `TikTools-${version}-windows-x86_64.zip`,
    `TikTools-${version}-linux-x86_64-installer.deb`,
    `TikTools-${version}-x86_64-installer.AppImage`,
    `TikTools-${version}-windows-x86_64-installer.exe`,
    ...(backend ? backendReleaseAssetNames(version) : []),
  ].sort();
}

export async function sha256Artifact(path: string): Promise<string> {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return hash.digest('hex');
}

export async function writeReleaseChecksums(directory: string, version: string, backend: boolean): Promise<void> {
  const expected = releaseAssetNames(version, backend);
  const actual = (await readdir(directory)).sort();
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(`Release inventory mismatch. Expected ${expected.join(', ')}, found ${actual.join(', ')}`);
  }
  const checksums: string[] = [];
  for (const name of expected) {
    const path = join(directory, name);
    const info = await lstat(path);
    if (!info.isFile() || info.size === 0) throw new Error(`Invalid release artifact: ${name}`);
    checksums.push(`${await sha256Artifact(path)}  ${name}`);
  }
  await writeFile(join(directory, 'SHA256SUMS.txt'), checksums.join('\n') + '\n', { flag: 'wx' });
}
