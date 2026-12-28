import { checkToolchainTarget, pluginCompiler, usePrebuilt } from '../lib/standalone-tools.ts';
import { cp, mkdir, rm, stat } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
import { buildProviderPackages, stageProviderPackages } from '../lib/provider-packaging.ts';
import { desktopAssetPrefix } from '../lib/release-assets.ts';

const repositoryRoot = resolve(import.meta.dir, '../..');
const supportedPlatforms = {
  'windows-x86_64': {
    archiveExtension: '.zip',
    binaryName: 'tiktools-desktop.exe',
    toolchainBinaryName: 'tiktools-toolchain.exe',
    rustTarget: 'x86_64-pc-windows-msvc',
  },
  'linux-x86_64': {
    archiveExtension: '.tar.gz',
    binaryName: 'tiktools-desktop',
    toolchainBinaryName: 'tiktools-toolchain',
    rustTarget: 'x86_64-unknown-linux-gnu',
  },
  'macos-aarch64': {
    archiveExtension: '.tar.gz',
    binaryName: 'tiktools-desktop',
    toolchainBinaryName: 'tiktools-toolchain',
    rustTarget: 'aarch64-apple-darwin',
  },
  'macos-x86_64': {
    archiveExtension: '.tar.gz',
    binaryName: 'tiktools-desktop',
    toolchainBinaryName: 'tiktools-toolchain',
    rustTarget: 'x86_64-apple-darwin',
  },
} as const;

type ReleasePlatform = keyof typeof supportedPlatforms;

function fail(message: string): never {
  throw new Error(`Release packaging failed: ${message}`);
}

function requiredEnvironment(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) fail(`${name} is required`);
  return value;
}

function run(command: string, args: string[]): string {
  const result = Bun.spawnSync({
    cmd: [command, ...args],
    cwd: repositoryRoot,
    stdout: 'pipe',
    stderr: 'inherit',
  });
  const output = result.stdout ? new TextDecoder().decode(result.stdout) : '';
  if (!result.success) fail(`${command} ${args.join(' ')} exited with code ${result.exitCode}`);
  return output;
}

async function isFile(path: string): Promise<boolean> {
  const info = await stat(path).catch(() => null);
  return info?.isFile() ?? false;
}

function isSupportedPlatform(value: string): value is ReleasePlatform {
  return Object.hasOwn(supportedPlatforms, value);
}

const args = process.argv.slice(2);
if (args.length > 1 || (args.length === 1 && args[0] !== '--stage-only')) {
  fail('expected no arguments or --stage-only');
}
const stageOnly = args.length === 1;

const tag = requiredEnvironment('RELEASE_TAG');
if (!/^v[^/]+$/.test(tag)) fail(`RELEASE_TAG must be a Git tag such as v0.1.0, got ${tag}`);
const version = tag.slice(1);
const platformValue = requiredEnvironment('RELEASE_PLATFORM');
if (!isSupportedPlatform(platformValue)) {
  fail(`RELEASE_PLATFORM must be one of ${Object.keys(supportedPlatforms).join(', ')}`);
}
const platform = supportedPlatforms[platformValue];

const webRoot = resolve(repositoryRoot, 'dist', 'web');
const webIndex = join(webRoot, 'index.html');
if (!(await isFile(webIndex))) {
  fail(`frontend output is missing ${webIndex}; run bun scripts/task.ts frontend-build first`);
}

const binaryPath = resolve(
  repositoryRoot,
  process.env.RELEASE_BINARY?.trim() || join('target', 'release', platform.binaryName),
);
if (!(await isFile(binaryPath))) {
  fail(`compiled desktop binary is missing ${binaryPath}`);
}
const override = process.env.RELEASE_TOOLCHAIN_BINARY?.trim();
if (!override && usePrebuilt) checkToolchainTarget(platformValue);
const toolchainBinaryPath = resolve(
  repositoryRoot,
  override || await pluginCompiler('release'),
);
if (!(await isFile(toolchainBinaryPath))) {
  fail(`compiled toolchain binary is missing ${toolchainBinaryPath}`);
}

// Packaging may also be invoked outside release CI. Check the tag, manifests,
// Packager config, and actual executable before touching existing staging.
const versionCheck = Bun.spawn([process.execPath, 'scripts/release/check-version.ts', '--binary'], {
  cwd: repositoryRoot,
  env: { ...process.env, RELEASE_TAG: tag, RELEASE_BINARY: binaryPath },
  stdin: 'ignore',
  stdout: 'inherit',
  stderr: 'inherit',
});
if (await versionCheck.exited !== 0) fail('release version verification failed');

const providers = await buildProviderPackages(repositoryRoot, {
  target: platformValue,
  rustTarget: platform.rustTarget,
});
const releaseDirectory = resolve(repositoryRoot, 'release');
const stagingDirectory = join(releaseDirectory, 'staging');
const bundleName = desktopAssetPrefix;
const bundleDirectory = join(stagingDirectory, bundleName);
const archiveName = `${desktopAssetPrefix}-${version}-${platformValue}${platform.archiveExtension}`;
const archivePath = join(releaseDirectory, archiveName);

await rm(bundleDirectory, { recursive: true, force: true });
if (!stageOnly) await rm(archivePath, { force: true });
await mkdir(bundleDirectory, { recursive: true });
// Packager lists this directory as a resource, even when all plugins are external.
await mkdir(join(bundleDirectory, 'plugins'));
const providerEntries = await stageProviderPackages(bundleDirectory, providers);

await cp(binaryPath, join(bundleDirectory, platform.binaryName));
await cp(toolchainBinaryPath, join(bundleDirectory, platform.toolchainBinaryName));
// User plugins are not bundled: they install separately (marketplace or .plugin
// files). The toolchain executable is the integrated compiler provider and is
// staged next to the desktop executable so the host can copy it into its
// built-in plugin package at runtime.
await cp(webRoot, join(bundleDirectory, 'web'), { recursive: true });
for (const file of ['LICENSE', 'README.md']) {
  const source = resolve(repositoryRoot, file);
  if (!(await isFile(source))) fail(`release documentation is missing ${source}`);
  await cp(source, join(bundleDirectory, file));
}

if (stageOnly) {
  console.log(`Package root: ${bundleDirectory}`);
  process.exit(0);
}

if (platformValue === 'windows-x86_64') {
  run('tar', ['-a', '-c', '-f', archivePath, '-C', stagingDirectory, bundleName]);
} else {
  run('tar', ['-czf', archivePath, '-C', stagingDirectory, bundleName]);
}

const archiveListing = platformValue === 'windows-x86_64'
  ? run('tar', ['-tf', archivePath])
  : run('tar', ['-tzf', archivePath]);
const listingEntries = archiveListing.split(/\r?\n/).map((entry) => entry.replaceAll('\\', '/'));
const expectedEntries = [
  platform.binaryName,
  platform.toolchainBinaryName,
  'web/index.html',
  'LICENSE',
  'README.md',
  ...providerEntries,
];
for (const relative of expectedEntries) {
  const expectedEntry = `${bundleName}/${relative}`;
  if (!listingEntries.some((entry) => entry === expectedEntry)) {
    fail(`archive ${archivePath} does not contain ${expectedEntry}`);
  }
}

// Verify the archive itself, not only the pre-archive staging directory. This
// catches layout regressions caused by the platform tar/ZIP implementation.
const extractedDirectory = join(stagingDirectory, 'verify-extracted');
await rm(extractedDirectory, { recursive: true, force: true });
await mkdir(extractedDirectory, { recursive: true });
run('tar', platformValue === 'windows-x86_64'
  ? ['-xf', archivePath, '-C', extractedDirectory]
  : ['-xzf', archivePath, '-C', extractedDirectory]);
const extractedBundle = join(extractedDirectory, bundleName);
for (const relative of expectedEntries) {
  if (!(await isFile(join(extractedBundle, relative)))) {
    fail(`extracted archive is missing ${bundleName}/${relative}`);
  }
}

console.log(`Created ${basename(archivePath)}`);
console.log(`Package root: ${bundleDirectory}`);
console.log(`Archive: ${archivePath}`);
