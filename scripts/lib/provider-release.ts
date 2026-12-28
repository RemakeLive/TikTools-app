import { createHash, randomUUID, createPublicKey, verify } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export interface ReleasePin {
  id: string;
  name: string;
  version: string;
  protocol: number;
  repository: string;
  publicKey: string;
  artifacts: Record<string, string>;
}

const sha256 = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');
const maxBinary = 256 * 1024 * 1024;

async function download(url: string, limit: number): Promise<Buffer> {
  const response = await fetch(url, { signal: AbortSignal.timeout(120_000) });
  if (!response.ok || !response.body) throw new Error(`provider download failed (${response.status}): ${url}`);
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > limit) {
      await reader.cancel();
      throw new Error('provider asset exceeds size limit');
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks, size);
}

export async function fetchRelease(pin: ReleasePin, target: string, cache?: string) {
  if (!/^remakelive-studio-provider-[a-z0-9-]+$/.test(pin.repository) || !/^\d+\.\d+\.\d+$/.test(pin.version)
      || !/^[a-f0-9]{64}$/.test(pin.publicKey) || !/^[a-z0-9_-]+$/.test(target)) {
    throw new Error(`invalid release metadata for ${pin.id}`);
  }
  const prefix = `https://github.com/RemakeLive/${pin.repository}/releases/download/v${pin.version}/${target}-`;
  const wanted = pin.artifacts[target] ?? '';
  // Only the explicit lock refresh command may discover a new digest.
  if (cache && !/^[a-f0-9]{64}$/.test(wanted)) throw new Error(`no signed release for ${pin.id} on ${target}`);
  const dir = cache ? join(cache, wanted) : undefined;
  async function asset(file: string, limit: number) {
    if (dir) {
      try {
        const bytes = await readFile(join(dir, file));
        if (bytes.length > limit) throw new Error('oversized cached provider asset');
        return bytes;
      } catch (error) {
        if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT')) throw error;
      }
    }
    return download(prefix + file, limit);
  }
  const bytes = await asset('provider.json', 65536);
  const digest = sha256(bytes);
  if (wanted && digest !== wanted) throw new Error('provider manifest digest mismatch');
  const signature = await asset('provider.sig', 64);
  const key = createPublicKey({
    key: Buffer.from('302a300506032b6570032100' + pin.publicKey, 'hex'), type: 'spki', format: 'der',
  });
  if (signature.length !== 64 || !verify(null, bytes, key, signature)) throw new Error('invalid provider signature');
  const manifest = JSON.parse(bytes.toString('utf8'));
  if (manifest.schemaVersion !== 1 || manifest.id !== pin.id || manifest.name !== pin.name ||
      manifest.version !== pin.version || manifest.protocol !== pin.protocol || manifest.target !== target ||
      typeof manifest.executable !== 'string' || !/^[a-z0-9-]+$/.test(manifest.executable)) {
    throw new Error('signed provider differs from selected package');
  }
  const executable = manifest.executable + (target.startsWith('windows-') ? '.exe' : '');
  const binary = await asset(executable, maxBinary);
  if (!binary.length || sha256(binary) !== manifest.sha256) throw new Error('provider binary digest mismatch');
  if (dir) {
    await mkdir(dir, { recursive: true });
    for (const [file, data] of Object.entries({ 'provider.json': bytes, 'provider.sig': signature, [executable]: binary })) {
      const dest = join(dir, file);
      if (await Bun.file(dest).exists()) continue;
      const tmp = dest + '.' + randomUUID();
      try {
        await writeFile(tmp, data, { flag: 'wx' });
        await rename(tmp, dest);
      } finally {
        await rm(tmp, { force: true });
      }
    }
  }
  return { id: pin.id, target, executable, binary, bytes, signature, manifest, digest };
}
