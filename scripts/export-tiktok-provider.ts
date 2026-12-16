import { lstat, mkdtemp, readFile, readdir, realpath, rename, rm, rmdir, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';

const app = resolve(import.meta.dir, '..');
const providerDirectory = join(app, 'providers/tiktok');
const signerUrl = 'https://github.com/RemakeLive/tiktok-signer';

function table(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error('expected Cargo TOML table');
  }
  return Object.fromEntries(Object.entries(value));
}

async function manifest(path: string): Promise<Record<string, unknown>> {
  return table(Bun.TOML.parse(await readFile(path, 'utf8')));
}

async function patchLocalSigner(
  checkout: string,
  out: string,
  exported: Record<string, unknown>,
): Promise<string[]> {
  const signer = await realpath(checkout);
  const lock = await manifest(join(out, 'Cargo.lock'));
  if (!Array.isArray(lock.package)) throw new Error('invalid provider Cargo.lock');
  const overrides: Record<string, { path: string }> = {};
  for (const value of lock.package) {
    const pkg = table(value);
    if (typeof pkg.name !== 'string' || !/^ttl-(?:live|sign)-[a-z-]+$/.test(pkg.name) ||
        typeof pkg.source !== 'string' || !pkg.source.startsWith(`git+${signerUrl}?`)) continue;
    const path = join(signer, 'crates', pkg.name);
    if (table((await manifest(join(path, 'Cargo.toml'))).package).name !== pkg.name) {
      throw new Error(`unexpected signer package at ${path}`);
    }
    overrides[pkg.name] = { path };
  }
  if (Object.keys(overrides).length === 0) throw new Error('no signer crates found in provider Cargo.lock');
  const patches = exported.patch === undefined ? {} : table(exported.patch);
  if (signerUrl in patches) throw new Error('provider manifest already overrides the signer');
  exported.patch = { ...patches, [signerUrl]: overrides };
  return Object.keys(overrides);
}

async function verifyDestination(path: string): Promise<boolean> {
  const info = await lstat(path).catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') return undefined;
    throw error;
  });
  if (!info) return false;
  if (!info.isDirectory() || (await readdir(path)).length !== 0) {
    throw new Error('provider export destination must be new or empty');
  }
  return true;
}

/** Export a relocatable workspace with only the TikTok provider and its path dependencies. */
export async function exportTikTokProvider(destination: string, signer?: string): Promise<void> {
  const path = resolve(destination);
  await verifyDestination(path);
  const temporary = await mkdtemp(join(dirname(path), '.tiktools-provider-export-'));
  try {
    const wrapper = await manifest(join(providerDirectory, 'Cargo.toml'));
    const pin = table(table(wrapper.dependencies)['tiktools-tiktok']);
    const url = 'https://github.com/RemakeLive/tiktools-provider-tiktok';
    if (pin.git !== url || typeof pin.rev !== 'string' || !/^[a-f0-9]{40}$/.test(pin.rev)) {
      throw new Error('expected a pinned TikTok provider commit');
    }
    // Match the app's LF checkout so fixture parity remains byte-for-byte on Windows.
    for (const args of [
      ['init', '-q'],
      ['fetch', '--depth=1', url, pin.rev],
      ['-c', 'core.autocrlf=false', 'checkout', '-q', '--detach', pin.rev],
    ]) {
      const child = Bun.spawn(['git', ...args], { cwd: temporary, stdin: 'ignore', stderr: 'inherit' });
      if (await child.exited !== 0) throw new Error('could not export pinned TikTok provider');
    }
    await rm(join(temporary, '.git'), { recursive: true });
    for (const fixture of ['gift', 'chat-inline-emote', 'emote-chat', 'deep-gift']) {
      const host = await readFile(join(app, 'crates/tiktools-core/tests/fixtures/live', fixture + '.json'));
      const provider = await readFile(join(temporary, 'tests/fixtures/live', fixture + '.json'));
      if (!host.equals(provider)) throw new Error('Host fixture differs from provider projection: ' + fixture);
    }
    const bundled = await Bun.file(join(providerDirectory, 'provider.json')).json();
    const upstream = await Bun.file(join(temporary, 'provider.json')).json();
    if (JSON.stringify(bundled) !== JSON.stringify(upstream)) throw new Error('Bundled provider manifest differs from upstream');
    const exported = await manifest(join(temporary, 'Cargo.toml'));
    const localSigner = signer ? await patchLocalSigner(signer, temporary, exported) : [];
    if (localSigner.length > 0) {
      await writeFile(join(temporary, 'Cargo.toml'), Bun.TOML.stringify(exported));
      const child = Bun.spawn(['cargo', 'update', '--workspace'], {
        cwd: temporary, stdin: 'ignore', stdout: 'inherit', stderr: 'inherit',
      });
      if (await child.exited !== 0) throw new Error('could not refresh the exported Cargo.lock');
      const refreshed = await manifest(join(temporary, 'Cargo.lock'));
      if (!Array.isArray(refreshed.package)) throw new Error('invalid exported Cargo.lock');
      const packages = refreshed.package.map(table);
      for (const crate of localSigner) {
        const matches = packages.filter((pkg) => pkg.name === crate);
        if (matches.length !== 1 || matches[0]?.source !== undefined) {
          throw new Error(`the local signer checkout is incompatible with the pinned requirements for ${crate}`);
        }
      }
    }
    if (await verifyDestination(path)) await rmdir(path);
    await rename(temporary, path);
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  if (!args[0] || ![1, 3].includes(args.length) ||
      (args.length === 3 && (args[1] !== '--signer' || !args[2]))) {
    throw new Error('usage: bun scripts/export-tiktok-provider.ts <new-or-empty-dir> [--signer <local-checkout>]');
  }
  await exportTikTokProvider(args[0], args[2]);
  console.log(`Exported the TikTok provider to ${resolve(args[0])}`);
}
