import { expect, test } from 'bun:test';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { exportTikTokProvider } from '../../../scripts/release/export-tiktok-provider.ts';

const app = resolve(import.meta.dir, '../../..');

test('exports a provider workspace that resolves independently with its original lock', async () => {
  const work = await mkdtemp(join(tmpdir(), 'tiktools-provider-source-'));
  const checkout = join(work, 'repo');
  try {
    await mkdir(checkout);
    await exportTikTokProvider(checkout, 25_000);
    const lock = await readFile(join(checkout, 'Cargo.lock'), 'utf8');
    const pins: { providers: Array<{ id: string, signerRevision?: string }> } = await Bun.file(join(app, 'providers.lock')).json();
    const revision = pins.providers.find(item => item.id === 'org.remakelive.tiktok')?.signerRevision;
    expect(revision).toMatch(/^[a-f0-9]{40}$/);
    const parsed = Bun.TOML.parse(lock);
    const packages = 'package' in parsed ? parsed.package : undefined;
    if (!Array.isArray(packages)) throw new Error('Expected a Cargo package list');
    const wrapper = Bun.TOML.parse(await readFile(join(app, 'providers/tiktok/Cargo.lock'), 'utf8'));
    if (!('package' in wrapper) || !Array.isArray(wrapper.package)) throw new Error('Missing provider package list');
    const engines = packages.filter(pkg => pkg.name === 'rquickjs-sys');
    expect(engines).toHaveLength(1);
    expect(engines[0].version).toMatch(/^0\.15\./);
    const embedded = wrapper.package.filter(pkg => pkg.name === 'rquickjs-sys');
    expect(embedded).toHaveLength(1);
    expect(embedded[0].version).toBe(engines[0].version);
    expect(embedded[0].checksum).toBe(engines[0].checksum);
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
    const sdk = packages.filter(pkg => ['tiktools-provider-sdk', 'tiktools-provider-api', 'tiktools-live'].includes(pkg.name));
    expect(sdk).toHaveLength(3);
    const host = Bun.TOML.parse(await readFile(join(app, 'Cargo.lock'), 'utf8'));
    if (!('package' in host) || !Array.isArray(host.package)) throw new Error('Missing host package list');
    expect(host.package.some(pkg => pkg.name === 'rquickjs-sys')).toBe(false);
    const source = host.package.find(pkg => pkg.name === 'tiktools-provider-sdk')?.source;
    expect(source).toMatch(/^git\+https:\/\/github\.com\/RemakeLive\/tiktools-provider-sdk\?rev=([a-f0-9]{40})#\1$/);
    for (const pkg of sdk) expect(pkg.source).toBe(source);
    expect(await readdir(checkout)).not.toContain('vendor');
    expect(packages.some(pkg => pkg.name === 'tiktools-tls')).toBe(false);
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}, 30_000); // Real pinned Git fetch and Cargo metadata, tracked in #431.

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

test.skipIf(process.platform === 'win32')('kills stalled direct children and removes partial exports', async () => {
  const work = await mkdtemp(join(tmpdir(), 'tiktools-hung-checkout-'));
  try {
    const pin = 'git+https://github.com/RemakeLive/remakelive-studio-provider-tiktok?rev=' + 'a'.repeat(40);
    const metadata = { packages: [{ dependencies: [{ name: 'tiktools-tiktok', source: pin }] }] };
    const stall = `echo "$$" > "$PID_FILE"
  trap "" TERM
  exec sleep 20`;
    await writeFile(join(work, 'cargo'), `#!/bin/sh
if [ "$STALL" = cargo ]
then
  ${stall}
fi
echo '${JSON.stringify(metadata)}'
`, { mode: 0o755 });
    await writeFile(join(work, 'git'), `#!/bin/sh
if [ "$1" = fetch ]
then
  ${stall}
fi
`, { mode: 0o755 });
    for (const command of ['cargo', 'git']) {
      const script = `import { exportTikTokProvider } from './scripts/release/export-tiktok-provider.ts';
        await exportTikTokProvider(process.env.DEST, 400);`;
      const pidFile = join(work, command + '.pid');
      const result = Bun.spawnSync([process.execPath, '-e', script], {
        cwd: app, timeout: 3000,
        env: { ...process.env, PATH: work + ':' + process.env.PATH, STALL: command, PID_FILE: pidFile, DEST: join(work, 'export') },
      });
      expect(result.exitCode).not.toBe(0);
      expect(result.stderr.toString()).toContain(command === 'cargo' ? 'cargo metadata timed out' : 'git fetch timed out');
      const pid = Number(await readFile(pidFile, 'utf8'));
      expect(pid).toBeGreaterThan(1);
      expect(() => process.kill(pid, 0)).toThrow(/ESRCH|No such process/i);
      await rm(pidFile);
      expect((await readdir(work)).sort()).toEqual(['cargo', 'git']);
    }
  } finally { await rm(work, { recursive: true, force: true }); }
});
