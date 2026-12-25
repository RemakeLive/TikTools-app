import assert from 'node:assert/strict';
import { createHash, createPublicKey, generateKeyPairSync, verify } from 'node:crypto';
import { mkdtemp, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { exportProviderPublicKey, providerTarget, signProviderPackage } from '../../../scripts/release/sign-provider-package.mjs';

test('signed mock and TikTok manifests bind the copied executable and match the raw trust key', async () => {
  const root = await mkdtemp(join(tmpdir(), 'tiktools-signed-provider-'));
  try {
    const { privateKey, publicKey } = generateKeyPairSync('ed25519');
    const key = join(root, 'signing.pem');
    const trust = join(root, 'test.pub');
    const binary = join(root, 'source-executable');
    await writeFile(key, privateKey.export({ type: 'pkcs8', format: 'pem' }));
    await writeFile(binary, 'fixture executable');
    await exportProviderPublicKey(key, trust);
    const raw = await readFile(trust);
    assert.equal(raw.length, 32);
    assert.deepEqual(raw, Buffer.from(publicKey.export({ format: 'jwk' }).x, 'base64url'));
    const trustKey = createPublicKey({ key: { kty: 'OKP', crv: 'Ed25519', x: raw.toString('base64url') }, format: 'jwk' });

    for (const provider of ['mock', 'tiktok']) {
      const out = join(root, provider);
      await signProviderPackage(`providers/${provider}/provider.json`, binary, key, out);
      const bytes = await readFile(join(out, 'provider.json'));
      const manifest = JSON.parse(bytes);
      const executable = process.platform === 'win32' ? `${manifest.executable}.exe` : manifest.executable;
      assert.deepEqual((await readdir(out)).sort(), [executable, 'provider.json', 'provider.sig'].sort());
      const copied = await readFile(join(out, executable));
      assert.equal(manifest.id, `org.remakelive.${provider}`);
      assert.equal(manifest.target, providerTarget());
      assert.equal(manifest.sha256, createHash('sha256').update(copied).digest('hex'));
      if (process.platform !== 'win32') assert.equal((await stat(join(out, executable))).mode & 0o111, 0o111);
      const signature = await readFile(join(out, 'provider.sig'));
      assert.equal(signature.length, 64);
      assert.equal(verify(null, bytes, trustKey, signature), true);
      assert.equal(verify(null, Buffer.concat([bytes, Buffer.from(' ')]), trustKey, signature), false);
      await assert.rejects(signProviderPackage(`providers/${provider}/provider.json`, binary, key, out), { code: 'EEXIST' });
      assert.deepEqual(await readFile(join(out, 'provider.json')), bytes);
    }
    await assert.rejects(exportProviderPublicKey(key, trust), { code: 'EEXIST' });
    assert.deepEqual(await readFile(trust), raw);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('refuses a wrong signing algorithm and unsafe executable names before writing output', async () => {
  const root = await mkdtemp(join(tmpdir(), 'tiktools-signed-provider-'));
  try {
    const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
    const key = join(root, 'key.pem');
    const binary = join(root, 'executable');
    const output = join(root, 'package');
    await writeFile(key, privateKey.export({ type: 'pkcs8', format: 'pem' }));
    await writeFile(binary, 'fixture');
    await assert.rejects(signProviderPackage('providers/mock/provider.json', binary, key, output), /Ed25519 private key/);
    const manifest = JSON.parse(await readFile('providers/mock/provider.json', 'utf8'));
    const template = join(root, 'template.json');
    for (const executable of ['../key.pem', 'CON', 'provider.sig']) {
      await writeFile(template, JSON.stringify({ ...manifest, executable }));
      await assert.rejects(signProviderPackage(template, binary, key, output), /invalid provider manifest/);
    }
    assert.deepEqual((await readdir(root)).sort(), ['executable', 'key.pem', 'template.json']);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('uses Rust OS and architecture names for package targets', () => {
  assert.equal(providerTarget('win32', 'x64'), 'windows-x86_64');
  assert.equal(providerTarget('darwin', 'arm64'), 'macos-aarch64');
  assert.equal(providerTarget('linux', 'arm64'), 'linux-aarch64');
});
