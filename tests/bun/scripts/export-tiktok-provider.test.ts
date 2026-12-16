import { expect, test } from 'bun:test';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { exportTikTokProvider } from '../../../scripts/export-tiktok-provider.ts';

const app = resolve(import.meta.dir, '../../..');

test('exports a provider workspace that resolves independently with its original lock', async () => {
  const work = await mkdtemp(join(tmpdir(), 'tiktools-provider-source-'));
  const checkout = join(work, 'repo');
  try {
    await mkdir(checkout);
    await exportTikTokProvider(checkout);
    const lock = await readFile(join(checkout, 'Cargo.lock'), 'utf8');
    const pins: { providers: Array<{ id: string, signerRevision?: string }> } = await Bun.file(join(app, 'providers.lock')).json();
    const revision = pins.providers.find(item => item.id === 'org.remakelive.tiktok')?.signerRevision;
    expect(revision).toMatch(/^[a-f0-9]{40}$/);
    const parsed = Bun.TOML.parse(lock);
    const packages = 'package' in parsed ? parsed.package : undefined;
    if (!Array.isArray(packages)) throw new Error('Expected a Cargo package list');
    const signer = packages.filter(pkg => /^ttl-(live|sign)-/.test(pkg.name));
    expect(signer.map(pkg => pkg.name).sort()).toEqual([
      'ttl-live-discovery',
      'ttl-live-events',
      'ttl-live-proto',
      'ttl-live-ws',
      'ttl-sign-core',
      'ttl-sign-embedded',
      'ttl-sign-headless',
    ]);
    for (const pkg of signer) {
      expect(pkg.source).toBe(`git+https://github.com/RemakeLive/tiktok-signer?rev=${revision}#${revision}`);
    }
    const metadata = Bun.spawnSync(
      ['cargo', 'metadata', '--format-version', '1', '--offline', '--locked', '--no-deps'],
      { cwd: checkout },
    );
    expect(metadata.stderr.toString()).toBe('');
    expect(metadata.exitCode).toBe(0);
    const root = JSON.parse(metadata.stdout.toString());
    expect(root.packages.map((pkg: { name: string }) => pkg.name)).toEqual(['tiktools-tiktok']);
    expect(await Bun.file(join(checkout, 'vendor/tiktools-provider-sdk/src/lib.rs')).exists()).toBe(true);
    expect(await Bun.file(join(checkout, 'vendor/tiktools-provider-api/src/lib.rs')).exists()).toBe(true);
    expect(await Bun.file(join(checkout, 'vendor/tiktools-live/src/lib.rs')).exists()).toBe(true);
    expect(await Bun.file(join(checkout, 'vendor/tiktools-tls/src/lib.rs')).exists()).toBe(true);
  } finally {
    await rm(work, { recursive: true, force: true });
  }
});

test('rejects export into an existing checkout and preserves its files', async () => {
  const work = await mkdtemp(join(tmpdir(), 'tiktools-provider-source-'));
  const existing = join(work, 'README.md');
  try {
    await writeFile(existing, 'existing checkout\n');
    await expect(exportTikTokProvider(work)).rejects.toThrow('provider export destination must be new or empty');
    expect(await readFile(existing, 'utf8')).toBe('existing checkout\n');
  } finally {
    await rm(work, { recursive: true, force: true });
  }
});
