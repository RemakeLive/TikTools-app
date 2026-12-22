/** Read-only opt-in check. CI and release builds continue using the pinned archives. */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const vendor = join(import.meta.dir, '../../vendor/tiktools-plugin-sdk');
const provenance: { packages: Record<string, { file: string; sha256: string }> } =
  JSON.parse(readFileSync(join(vendor, 'provenance.json'), 'utf8'));

export function comparePublication(name: string, version: string, bytes: Uint8Array, metadata: unknown) {
  if (!metadata || typeof metadata !== 'object' ||
      !('name' in metadata) || metadata.name !== name ||
      !('version' in metadata) || metadata.version !== version ||
      !('dist' in metadata) || !metadata.dist || typeof metadata.dist !== 'object' ||
      !('integrity' in metadata.dist)) return 'invalid metadata';
  const expected = 'sha512-' + createHash('sha512').update(bytes).digest('base64');
  return metadata.dist.integrity === expected ? 'identical' : 'different archive';
}

if (import.meta.main) {
  for (const [name, archive] of Object.entries(provenance.packages)) {
    try {
      const bytes = readFileSync(join(vendor, archive.file));
      if (createHash('sha256').update(bytes).digest('hex') !== archive.sha256) throw new Error('local checksum mismatch');
      const version = archive.file.match(/-(\d+\.\d+\.\d+)\.tgz$/)?.[1];
      if (!version) throw new Error('unexpected archive version');
      const url = new URL(encodeURIComponent(name) + '/' + version, 'https://registry.npmjs.org/');
      const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(10_000) });
      const result = response.ok ? comparePublication(name, version, bytes, await response.json())
        : response.status === 404 ? 'not publicly available' : 'registry returned ' + response.status;
      console.log(name, version, result);
      if (result !== 'identical') process.exitCode = 1;
    } catch (error) {
      console.error(name, error instanceof Error ? error.message : 'lookup failed');
      process.exitCode = 1;
    }
  }
}
