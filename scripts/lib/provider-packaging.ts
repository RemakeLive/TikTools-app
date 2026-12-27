import { fetchRelease, type ReleasePin } from './provider-release.ts';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { chmod, copyFile, lstat, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

const SIGNER_URL = 'https://github.com/RemakeLive/tiktok-signer';
const TIKTOK_PROVIDER = 'org.remakelive.tiktok';
const MANIFEST = 'provider.json';
const COMPONENT = /^[a-z0-9][a-z0-9._-]*$/;
const REVISION = /^[0-9a-f]{40}$/;

interface ProviderPin extends ReleasePin {
  source: string;
  signerRevision?: string;
}

export interface ProviderPlatform {
  target: string;
  rustTarget: string;
}

/** Cargo includes an explicit build target in the application artifact path. */
export function providerArtifactRoot(
  root: string,
  profile: 'debug' | 'release',
  env: NodeJS.ProcessEnv = process.env,
): string {
  const target = env.CARGO_BUILD_TARGET?.trim();
  const directory = env.CARGO_TARGET_DIR?.trim() || env.CARGO_BUILD_TARGET_DIR?.trim() || 'target';
  return resolve(root, directory, target ? component(target, 'build target') : '', profile);
}

type ProviderPackage = Awaited<ReturnType<typeof fetchRelease>> | {
  id: string;
  executable: string;
  manifest: Record<string, unknown>;
  target: string;
  binary: string;
}

function record(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error('expected a provider metadata object');
  }
  return Object.fromEntries(Object.entries(value));
}

function string(value: unknown, name: string): string {
  if (typeof value !== 'string' || value.trim() !== value || !value) {
    throw new Error(`invalid provider ${name}`);
  }
  return value;
}

function component(value: unknown, name: string): string {
  const text = string(value, name);
  if (!COMPONENT.test(text) || text.endsWith('.')) throw new Error(`invalid provider ${name}`);
  return text;
}

async function readPins(repository: string) {
  const lock = record(await Bun.file(join(repository, 'providers.lock')).json());
  if (lock.schemaVersion !== 2 || !Array.isArray(lock.providers) || lock.providers.length === 0) {
    throw new Error('invalid providers.lock');
  }
  const ids = new Set<string>();
  const providers = lock.providers.map((value): ProviderPin => {
    const pin = record(value);
    const id = component(pin.id, 'ID');
    const source = string(pin.source, 'source path');
    const artifacts = Object.fromEntries(Object.entries(record(pin.artifacts)).map(([key, value]) =>
      [component(key, 'target'), string(value, 'manifest digest')]));
    const name = string(pin.name, 'name');
    const repositoryName = component(pin.repository, 'repository');
    const publicKey = string(pin.publicKey, 'public key');
    const signerRevision = pin.signerRevision === undefined ? undefined : string(pin.signerRevision, 'signer revision');
    if (ids.has(id) || !source.startsWith('providers/') ||
        source.split('/').some((part) => !COMPONENT.test(part) || part.endsWith('.')) ||
        (id === TIKTOK_PROVIDER && !signerRevision) ||
        (signerRevision !== undefined && !REVISION.test(signerRevision)) || pin.protocol !== 1) {
      throw new Error(`invalid lock entry for provider ${id}`);
    }
    ids.add(id);
    return {
      id, version: string(pin.version, 'version'), protocol: pin.protocol, source, signerRevision,
      name, artifacts, repository: repositoryName, publicKey,
    };
  });
  // Catalog membership allows installation. Only explicitly reviewed IDs ship.
  if (!Array.isArray(lock.defaultBundle)) throw new Error('missing providers.lock defaultBundle');
  const defaultBundle = lock.defaultBundle.map(value => component(value, 'default bundle ID'));
  if (new Set(defaultBundle).size !== defaultBundle.length || defaultBundle.some(id => !ids.has(id))) {
    throw new Error('invalid providers.lock defaultBundle');
  }
  return { providers, defaultBundle };
}

async function checkSignerPin(directory: string, expected: string): Promise<void> {
  const lock = record(Bun.TOML.parse(await readFile(join(directory, 'Cargo.lock'), 'utf8')));
  if (!Array.isArray(lock.package)) throw new Error('invalid provider Cargo.lock');
  const signer = lock.package
    .map(record)
    .filter(({ name }) => typeof name === 'string' && /^ttl-(?:live|sign)-/.test(name));
  const pinnedSource = `git+${SIGNER_URL}?rev=${expected}#${expected}`;
  if (signer.length === 0 || signer.some(({ source }) => source !== pinnedSource)) {
    throw new Error(`provider Cargo.lock must pin every signer crate to ${expected}`);
  }
}

async function fileHash(path: string): Promise<string> {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return hash.digest('hex');
}

/** Fetch signed releases by default. Source builds require an explicit developer choice. */
export async function buildProviderPackages(
  repository: string,
  platform: ProviderPlatform,
  profile: 'debug' | 'release' = 'release',
  env: NodeJS.ProcessEnv = process.env,
): Promise<ProviderPackage[]> {
  const disabled = env.TIKTOOLS_NO_BUNDLED_PROVIDERS === '1';
  const override = env.TIKTOOLS_TIKTOK_PROVIDER_SOURCE?.trim();
  if (disabled && override) throw new Error('a provider source override requires bundled providers');
  const requested = env.TIKTOOLS_BUNDLED_PROVIDERS;
  if (disabled && requested !== undefined) throw new Error('conflicting bundled provider settings');
  if (disabled) return [];

  const { providers, defaultBundle } = await readPins(repository);
  const candidates = new Map(providers.map(pin => [pin.id, pin]));
  const ids = requested === undefined ? defaultBundle : requested.split(',').map(id => id.trim());
  if (new Set(ids).size !== ids.length) throw new Error('duplicate bundled provider');
  const pins = ids.map(id => {
    const pin = candidates.get(id);
    if (!pin) throw new Error(`unknown bundled provider: ${id}`);
    return pin;
  });
  if (override && !ids.includes(TIKTOK_PROVIDER)) throw new Error('TikTok source supplied for an excluded provider');
  const packages: ProviderPackage[] = [];
  for (const pin of pins) {
    const fromLocalSource = override && pin.id === TIKTOK_PROVIDER;
    if (!fromLocalSource && env.TIKTOOLS_BUILD_PROVIDERS_FROM_SOURCE !== '1') {
      packages.push(await fetchRelease(pin, platform.target, join(repository, 'target', 'provider-releases')));
      continue;
    }
    const directory = resolve(repository, fromLocalSource ? override : pin.source);
    const manifest = record(await Bun.file(join(directory, MANIFEST)).json());
    const version = string(manifest.version, 'version');
    if (manifest.id !== pin.id || (!fromLocalSource && version !== pin.version) ||
        manifest.protocol !== pin.protocol || manifest.schemaVersion !== 1) {
      throw new Error(`provider manifest differs from providers.lock for ${pin.id}`);
    }

    if (!fromLocalSource && pin.signerRevision) await checkSignerPin(directory, pin.signerRevision);
    const executable = component(manifest.executable, 'executable');
    const targetDirectory = join(repository, 'target', 'provider-build', pin.id);
    const cargoArguments = [
      'build', '--manifest-path', join(directory, 'Cargo.toml'), '--locked', '--bin', executable,
      '--target', platform.rustTarget, '--target-dir', targetDirectory,
    ];
    if (profile === 'release') cargoArguments.push('--release');
    const buildEnvironment = { ...env };
    delete buildEnvironment.CARGO_BUILD_BUILD_DIR;
    const child = Bun.spawn(['node', 'scripts/build/cargo-with-linker.mjs', ...cargoArguments], {
      cwd: repository,
      env: buildEnvironment,
      stdin: 'ignore',
      stdout: 'inherit',
      stderr: 'inherit',
    });
    if (await child.exited !== 0) throw new Error(`Cargo could not build provider ${pin.id}`);
    const executableName = platform.target.startsWith('windows-') ? `${executable}.exe` : executable;
    const binary = join(targetDirectory, platform.rustTarget, profile, executableName);
    if (!(await lstat(binary)).isFile()) throw new Error(`missing built provider ${pin.id}`);
    packages.push({ id: pin.id, executable: executableName, manifest, target: platform.target, binary });
  }
  return packages;
}

/** Layout shared by portable archives, installers and development binaries. */
export async function stageProviderPackages(directory: string, packages: readonly ProviderPackage[]): Promise<string[]> {
  const root = join(directory, 'providers');
  await mkdir(root, { recursive: true });
  const entries: string[] = [];
  for (const pkg of packages) {
    const destination = join(root, pkg.id);
    await mkdir(destination, { recursive: true });
    const binary = join(destination, pkg.executable);
    if ('signature' in pkg) {
      await writeFile(binary, pkg.binary);
      await writeFile(join(destination, MANIFEST), pkg.bytes);
      await writeFile(join(destination, 'provider.sig'), pkg.signature);
      entries.push(`providers/${pkg.id}/provider.sig`);
    } else {
      await copyFile(pkg.binary, binary);
      const manifest = { ...pkg.manifest, target: pkg.target, sha256: await fileHash(binary) };
      await writeFile(join(destination, MANIFEST), `${JSON.stringify(manifest, null, 2)}\n`);
    }
    if (!pkg.target.startsWith('windows-')) await chmod(binary, 0o755);
    entries.push(`providers/${pkg.id}/${MANIFEST}`, `providers/${pkg.id}/${pkg.executable}`);
  }
  return entries;
}
