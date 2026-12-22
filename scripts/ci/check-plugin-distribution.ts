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

// Fetch only the canonical registry path derived from local provenance.
// A matching metadata digest alone does not prove the tarball is available.
export async function verifyArchive(
  name: string, version: string, bytes: Uint8Array, metadata: unknown,
  download: (url: URL) => Promise<Response>,
) {
  const result = comparePublication(name, version, bytes, metadata);
  if (result !== 'identical') return result;
  const filename = name.slice(name.lastIndexOf('/') + 1) + '-' + version + '.tgz';
  const url = new URL(name + '/-/' + filename, 'https://registry.npmjs.org/');
  const response = await download(url);
  if (!response.ok || !response.body) return 'archive unavailable';
  const reader = response.body.getReader();
  let offset = 0;
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) return offset === bytes.length ? 'identical' : 'truncated archive';
      const end = offset + chunk.value.length;
      if (end > bytes.length || !Buffer.from(chunk.value).equals(bytes.subarray(offset, end))) {
        return 'different archive';
      }
      offset = end;
    }
  } finally {
    await reader.cancel();
  }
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
      const result = response.ok ? await verifyArchive(name, version, bytes, await response.json(),
        target => fetch(target, { redirect: 'error', signal: AbortSignal.timeout(15_000) }))
        : response.status === 404 ? 'not publicly available' : 'registry returned ' + response.status;
      console.log(name, version, result);
      if (result !== 'identical') process.exitCode = 1;
    } catch (error) {
      console.error(name, error instanceof Error ? error.message : 'lookup failed');
      process.exitCode = 1;
    }
  }
}
