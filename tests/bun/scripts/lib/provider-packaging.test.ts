import { expect, test } from 'bun:test';
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildProviderPackages, providerArtifactRoot, stageProviderPackages } from '@repo/scripts/lib/provider-packaging.ts';

const fixtureEnv: NodeJS.ProcessEnv = { ...process.env, TIKTOOLS_BUILD_PROVIDERS_FROM_SOURCE: '1' };
const metadata = { name: 'TikTok LIVE', repository: 'remakelive-studio-provider-tiktok', publicKey: 'a'.repeat(64), artifacts: {} };
delete fixtureEnv.TIKTOOLS_NO_BUNDLED_PROVIDERS;
delete fixtureEnv.TIKTOOLS_BUNDLED_PROVIDERS;
delete fixtureEnv.TIKTOOLS_TIKTOK_PROVIDER_SOURCE;

test('matches the Cargo artifact path for targeted and default builds', () => {
  const root = tmpdir();
  for (const profile of ['debug', 'release'] as const) {
    expect(providerArtifactRoot(root, profile, {})).toBe(join(root, 'target', profile));
    const target = 'x86_64-unknown-linux-gnu';
    expect(providerArtifactRoot(root, profile, { CARGO_BUILD_TARGET: target, CARGO_TARGET_DIR: 'custom' }))
      .toBe(join(root, 'custom', target, profile));
  }
});

const version = '1.0.0';
const id = 'org.remakelive.tiktok';
const executable = 'tiktools-provider-tiktok';
const revision = 'fb16fee9840b218d72609cf7563548fbdbb01c2c';
const releaseTarget = { target: 'linux-x86_64', rustTarget: 'x86_64-unknown-linux-gnu' };

async function makeRepository(work: string): Promise<string> {
  const source = 'providers/tiktok';
  const directory = join(work, source);
  await mkdir(directory, { recursive: true });
  await mkdir(join(work, 'scripts', 'build'), { recursive: true });
  await writeFile(join(work, 'providers.lock'), JSON.stringify({
    schemaVersion: 2, defaultBundle: [id], providers: [{ ...metadata, id, version, protocol: 1, source, signerRevision: revision }],
  }));
  await writeFile(join(directory, 'Cargo.lock'), [
    'version = 4',
    '[[package]]',
    'name = "ttl-live-proto"',
    'version = "0.4.0"',
    `source = "git+https://github.com/RemakeLive/tiktok-signer?rev=${revision}#${revision}"`,
  ].join('\n'));
  await writeFile(join(directory, 'Cargo.toml'), '[workspace]\n');
  await writeFile(join(directory, 'provider.json'), JSON.stringify({
    schemaVersion: 1, id, name: 'TikTok LIVE', version, protocol: 1, executable,
  }));
  // Exercise the real build arguments and staging against a fixture executable.
  await writeFile(join(work, 'scripts/build/cargo-with-linker.mjs'), `
    import { mkdirSync, writeFileSync } from 'node:fs';
    import { join } from 'node:path';
    const args = process.argv.slice(2);
    const get = flag => args[args.indexOf(flag) + 1];
    if (args[0] !== 'build' || !args.includes('--locked') ||
        !get('--manifest-path').endsWith('Cargo.toml')) process.exit(1);
    const platform = get('--target');
    const out = join(get('--target-dir'), platform, args.includes('--release') ? 'release' : 'debug');
    mkdirSync(out, { recursive: true });
    writeFileSync(join(out, get('--bin') + (platform.includes('windows') ? '.exe' : '')), 'provider bytes');
  `);
  return directory;
}

test('builds a locked provider and stages a platform-specific manifest beside the app', async () => {
  const work = await mkdtemp(join(tmpdir(), 'tiktools-provider-test-'));
  try {
    await makeRepository(work);
    const target = { target: 'windows-x86_64', rustTarget: 'x86_64-pc-windows-msvc' };
    const packages = await buildProviderPackages(work, target, 'release', { ...fixtureEnv });
    const staging = join(work, 'stage');
    const relative = `providers/${id}`;
    expect(await stageProviderPackages(staging, packages))
      .toEqual([`${relative}/provider.json`, `${relative}/${executable}.exe`]);
    const manifest = await Bun.file(join(staging, relative, 'provider.json')).json();
    expect(manifest).toEqual({
      schemaVersion: 1, id, name: 'TikTok LIVE', version, protocol: 1, executable,
      target: target.target, sha256: new Bun.CryptoHasher('sha256').update('provider bytes').digest('hex'),
    });
    expect(await readFile(join(staging, relative, `${executable}.exe`), 'utf8')).toBe('provider bytes');
  } finally {
    await rm(work, { recursive: true, force: true });
  }
});

test('fails when the provider Cargo lock selects another signer revision', async () => {
  const work = await mkdtemp(join(tmpdir(), 'tiktools-provider-test-'));
  try {
    const directory = await makeRepository(work);
    const lock = join(directory, 'Cargo.lock');
    await writeFile(lock, (await readFile(lock, 'utf8')).replaceAll(revision, '0'.repeat(40)));
    await expect(buildProviderPackages(work, releaseTarget, 'release', { ...fixtureEnv }))
      .rejects.toThrow('provider Cargo.lock must pin every signer crate');
  } finally {
    await rm(work, { recursive: true, force: true });
  }
});

test('supports staging a local development source and packaging without providers', async () => {
  const work = await mkdtemp(join(tmpdir(), 'tiktools-provider-test-'));
  try {
    const source = await makeRepository(work);
    const local = join(work, 'local-provider');
    await mkdir(local);
    await writeFile(join(local, 'Cargo.toml'), '[workspace]\n');
    const manifest = await readFile(join(source, 'provider.json'), 'utf8');
    await writeFile(join(local, 'provider.json'), manifest.replace(version, '1.1.0-dev.1'));
    const packages = await buildProviderPackages(work, releaseTarget, 'debug', {
      ...fixtureEnv, TIKTOOLS_TIKTOK_PROVIDER_SOURCE: local,
    });
    const staging = join(work, 'stage');
    await stageProviderPackages(staging, packages);
    const bundled = await Bun.file(join(staging, 'providers', id, 'provider.json')).json();
    expect(bundled.version).toBe('1.1.0-dev.1');
    if (process.platform !== 'win32') {
      const info = await stat(join(staging, 'providers', id, executable));
      expect(info.mode & 0o111).toBe(0o111);
    }

    const empty = await buildProviderPackages(work, releaseTarget, 'debug', {
      ...fixtureEnv, TIKTOOLS_NO_BUNDLED_PROVIDERS: '1',
    });
    expect(await stageProviderPackages(join(work, 'empty'), empty)).toEqual([]);
  } finally {
    await rm(work, { recursive: true, force: true });
  }
});

test('bundles a second provider without a signer pin and still requires the TikTok pin', async () => {
  const work = await mkdtemp(join(tmpdir(), 'tiktools-provider-test-'));
  try {
    await makeRepository(work);
    const source = 'providers/mock';
    const mock = join(work, source);
    const mockId = 'org.remakelive.mock';
    const mockExecutable = 'tiktools-provider-mock';
    const pin = { ...metadata, id: mockId, version, protocol: 1, source };
    await mkdir(mock);
    await writeFile(join(mock, 'Cargo.toml'), '[workspace]\n');
    await writeFile(join(mock, 'provider.json'), JSON.stringify({
      schemaVersion: 1, id: mockId, name: 'Mock LIVE', version, protocol: 1, executable: mockExecutable,
    }));
    const lock = join(work, 'providers.lock');
    // An excluded provider should not need a checkout, signer or compiler.
    const inventory = await Bun.file(lock).json();
    await writeFile(lock, JSON.stringify({ schemaVersion: 2, defaultBundle: [id], providers: [...inventory.providers, pin] }));
    const defaults = await buildProviderPackages(work, releaseTarget, 'release', fixtureEnv);
    expect(defaults.map(pkg => pkg.id)).toEqual([id]);
    await rm(join(work, 'providers/tiktok'), { recursive: true });
    for (const selection of ['', 'missing', mockId + ',' + mockId]) {
      await expect(buildProviderPackages(work, releaseTarget, 'debug', {
        ...fixtureEnv, TIKTOOLS_BUNDLED_PROVIDERS: selection,
      })).rejects.toThrow('bundled provider');
    }
    const built = await buildProviderPackages(work, releaseTarget, 'debug', {
      ...fixtureEnv, TIKTOOLS_BUNDLED_PROVIDERS: mockId,
    });
    expect(await stageProviderPackages(join(work, 'stage'), built)).toEqual([
      `providers/${mockId}/provider.json`, `providers/${mockId}/${mockExecutable}`,
    ]);

    await writeFile(lock, JSON.stringify({ schemaVersion: 2, defaultBundle: [id], providers: [{ ...pin, id }] }));
    await expect(buildProviderPackages(work, releaseTarget, 'release', { ...fixtureEnv }))
      .rejects.toThrow('invalid lock entry for provider');
  } finally {
    await rm(work, { recursive: true, force: true });
  }
});

test('rejects missing, duplicate or unknown bundle defaults before packaging', async () => {
  const work = await mkdtemp(join(tmpdir(), 'tiktools-provider-test-'));
  try {
    await makeRepository(work);
    const path = join(work, 'providers.lock');
    const lock = await Bun.file(path).json();
    for (const defaultBundle of [undefined, [id, id], ['unknown']]) {
      await writeFile(path, JSON.stringify({ ...lock, defaultBundle }));
      await expect(buildProviderPackages(work, releaseTarget, 'release', fixtureEnv))
        .rejects.toThrow('providers.lock defaultBundle');
    }
  } finally {
    await rm(work, { recursive: true, force: true });
  }
});
