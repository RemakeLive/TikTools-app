import { cp, lstat, mkdir, mkdtemp, readFile, readdir, realpath, rename, rm, rmdir, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';

const app = resolve(import.meta.dir, '..');
const providerDirectory = join(app, 'providers/tiktok');
const pathCrates = ['tiktools-live', 'tiktools-provider-api', 'tiktools-provider-sdk', 'tiktools-tls'];
const dependencyTables = ['dependencies', 'dev-dependencies', 'build-dependencies'];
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

function materializeDependencies(
  sections: Record<string, unknown>,
  inherited: Record<string, unknown>,
): void {
  for (const key of dependencyTables) {
    if (sections[key] === undefined) continue;
    const dependencies = table(sections[key]);
    for (const [name, value] of Object.entries(dependencies)) {
      if (typeof value === 'string') continue;
      const entry = table(value);
      if (entry.workspace !== true) continue;
      const base = inherited[name];
      if (base === undefined) throw new Error(`missing inherited Cargo dependency ${name}`);
      const definition = typeof base === 'string' ? { version: base } : table(base);
      delete entry.workspace;
      if (Array.isArray(definition.features) && Array.isArray(entry.features)) {
        entry.features = [...new Set([...definition.features, ...entry.features])];
      }
      dependencies[name] = { ...definition, ...entry };
    }
    sections[key] = dependencies;
  }
}

function independentManifest(
  original: Record<string, unknown>,
  defaults: Record<string, unknown>,
  inherited: Record<string, unknown>,
): Record<string, unknown> {
  const pkg = table(original.package);
  for (const [field, value] of Object.entries(pkg)) {
    if (typeof value === 'object' && value !== null && table(value).workspace === true) {
      if (!(field in defaults)) throw new Error(`missing inherited Cargo package field ${field}`);
      pkg[field] = defaults[field];
    }
  }
  original.package = pkg;
  materializeDependencies(original, inherited);
  if (original.target !== undefined) {
    const targets = table(original.target);
    for (const [target, sections] of Object.entries(targets)) {
      const scope = table(sections);
      materializeDependencies(scope, inherited);
      targets[target] = scope;
    }
    original.target = targets;
  }
  return original;
}

async function writeManifest(path: string, value: Record<string, unknown>): Promise<void> {
  await writeFile(path, Bun.TOML.stringify(value));
}

async function vendorPathCrates(out: string): Promise<void> {
  const defaults = table((await manifest(join(app, 'Cargo.toml'))).workspace);
  const pkg = table(defaults.package);
  const dependencies = table(defaults.dependencies);
  for (const crate of pathCrates) {
    const source = join(app, 'crates', crate);
    const vendor = join(out, 'vendor', crate);
    await mkdir(vendor, { recursive: true });
    await cp(join(source, 'src'), join(vendor, 'src'), { recursive: true });
    const concrete = independentManifest(await manifest(join(source, 'Cargo.toml')), pkg, dependencies);
    await writeManifest(join(vendor, 'Cargo.toml'), concrete);
  }
  const tlsTests = 'tests/rust/tiktools-tls';
  await cp(join(app, tlsTests), join(out, tlsTests), { recursive: true });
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
    for (const file of ['Cargo.lock', 'provider.json']) {
      await cp(join(providerDirectory, file), join(temporary, file));
    }
    for (const directory of ['examples', 'src', 'tests']) {
      await cp(join(providerDirectory, directory), join(temporary, directory), { recursive: true });
    }
    await cp(join(app, 'LICENSE'), join(temporary, 'LICENSE'));
    await vendorPathCrates(temporary);

    const exported = await manifest(join(providerDirectory, 'Cargo.toml'));
    const dependencies = table(exported.dependencies);
    for (const crate of pathCrates) {
      if (dependencies[crate] !== undefined) {
        dependencies[crate] = { ...table(dependencies[crate]), path: `vendor/${crate}` };
      }
    }
    exported.dependencies = dependencies;
    const workspace = table(exported.workspace);
    exported.workspace = { ...workspace, exclude: pathCrates.map((crate) => `vendor/${crate}`) };
    const localSigner = signer ? await patchLocalSigner(signer, temporary, exported) : [];
    await writeManifest(join(temporary, 'Cargo.toml'), exported);
    await writeFile(join(temporary, '.gitignore'), '/target/\n');
    await writeFile(join(temporary, 'README.md'), [
      '# TikTok LIVE provider',
      '',
      'Build the executable from this source checkout.',
      '',
      '```sh',
      'cargo build --release --locked --bin tiktools-provider-tiktok',
      '```',
      '',
      'The generated executable and the provider manifest form a TikTools LIVE provider package.',
      'This source export carries the provider SDK and TLS helper as local Cargo dependencies.',
      '',
    ].join('\n'));

    if (localSigner.length > 0) {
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
