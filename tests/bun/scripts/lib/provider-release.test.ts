import { expect, test } from 'bun:test';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildProviderPackages, stageProviderPackages } from '@repo/scripts/lib/provider-packaging.ts';

const target = 'linux-x86_64';
const id = 'org.example.live';
const executable = 'example-live';
const hash = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');

test('packages signed cached assets without Cargo and rejects any modified input', async () => {
  const root = await mkdtemp(join(tmpdir(), 'provider-release-'));
  try {
    const { privateKey, publicKey } = generateKeyPairSync('ed25519');
    const binary = Buffer.from('test provider');
    const metadata = { id, version: '1.2.3', name: 'Example', protocol: 1 };
    const manifest = Buffer.from(JSON.stringify({ ...metadata, schemaVersion: 1, target, executable, sha256: hash(binary) }) + '\n');
    const signature = sign(null, manifest, privateKey);
    const cache = join(root, 'target', 'provider-releases', hash(manifest));
    await mkdir(cache, { recursive: true });
    const files = { 'provider.json': manifest, 'provider.sig': signature, [executable]: binary };
    const pin = {
      ...metadata,
      source: 'providers/example',
      repository: 'remakelive-studio-provider-example',
      publicKey: publicKey.export({ type: 'spki', format: 'der' }).subarray(-32).toString('hex'),
      artifacts: { [target]: hash(manifest) },
    };
    const platform = { target, rustTarget: 'x86_64-unknown-linux-gnu' };
    const build = () => buildProviderPackages(root, platform, 'release', {});
    const lock = join(root, 'providers.lock');
    await writeFile(lock, JSON.stringify({ schemaVersion: 2, defaultBundle: [], providers: [pin] }));
    expect(await build()).toEqual([]);
    for (const [name, bytes] of Object.entries(files)) await writeFile(join(cache, name), bytes);

    // No source checkout, build wrapper or toolchain is available in this fixture.
    const selected = { TIKTOOLS_BUNDLED_PROVIDERS: id };
    const optional = await buildProviderPackages(root, platform, 'release', selected);
    expect(optional.map(pkg => pkg.id)).toEqual([id]);
    await writeFile(join(cache, executable), Buffer.alloc(binary.length));
    await expect(buildProviderPackages(root, platform, 'release', selected)).rejects.toThrow('digest mismatch');
    await writeFile(join(cache, executable), binary);
    await writeFile(lock, JSON.stringify({ schemaVersion: 2, defaultBundle: [id], providers: [pin] }));
    const staged = join(root, 'bundle');
    await stageProviderPackages(staged, await build());
    for (const [name, bytes] of Object.entries(files)) {
      expect(await readFile(join(staged, 'providers', id, name))).toEqual(bytes);
      await writeFile(join(cache, name), Buffer.alloc(bytes.length));
      await expect(build()).rejects.toThrow(/digest mismatch|invalid provider signature/);
      await writeFile(join(cache, name), bytes);
    }
    await expect(buildProviderPackages(root, { ...platform, target: 'windows-x86_64' }, 'release', {}))
      .rejects.toThrow('no signed release');
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
