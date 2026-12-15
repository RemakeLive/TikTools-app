import { mkdir, mkdtemp, rename, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { buildProviderPackages, stageProviderPackages } from './lib/provider-packaging.ts';

const args = process.argv.slice(2);
if (args.length > 1 || (args.length === 1 && args[0] !== '--release')) {
  throw new Error('usage: bun scripts/stage-bundled-providers.ts [--release]');
}
const profile = args.length === 1 ? 'release' : 'debug';
const root = resolve(import.meta.dir, '..');
const platform = process.platform === 'win32' ? 'windows'
  : process.platform === 'darwin' ? 'macos'
  : process.platform;
const arch = process.arch === 'arm64' ? 'aarch64' : process.arch === 'x64' ? 'x86_64' : '';
const toolchain = {
  windows: 'pc-windows-msvc',
  macos: 'apple-darwin',
  linux: 'unknown-linux-gnu',
}[platform];
if (!arch || !toolchain) throw new Error('bundled providers are unavailable on this build host');
const target = { target: `${platform}-${arch}`, rustTarget: `${arch}-${toolchain}` };
const packages = await buildProviderPackages(root, target, profile);

const targetRoot = resolve(root, process.env.CARGO_TARGET_DIR?.trim() || 'target', profile);
await mkdir(targetRoot, { recursive: true });
const staging = await mkdtemp(join(targetRoot, '.providers-'));
const destination = join(targetRoot, 'providers');
const backup = join(staging, 'previous');
let preserveBackup = false;
try {
  await stageProviderPackages(staging, packages);
  const replaced = await rename(destination, backup).then(() => true, (error: NodeJS.ErrnoException) => {
    if (error.code !== 'ENOENT') throw error;
    return false;
  });
  try {
    await rename(join(staging, 'providers'), destination);
  } catch (error) {
    if (replaced) {
      try {
        await rename(backup, destination);
      } catch (restoreError) {
        preserveBackup = true;
        throw new Error(`could not restore bundled providers from ${backup}`, { cause: restoreError });
      }
    }
    throw error;
  }
  console.log(`Bundled providers staged at ${destination}`);
} finally {
  if (!preserveBackup) await rm(staging, { recursive: true, force: true });
}
