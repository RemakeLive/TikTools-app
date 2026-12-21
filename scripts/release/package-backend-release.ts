/** Build source-package, public Rust documentation and generated SDK release artifacts. */
import { execFileSync } from 'node:child_process';
import { constants } from 'node:fs';
import { copyFile, cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
import { checkControlContract } from '../../docs/scripts/control-contract.ts';
import { normalizeVersion, readWorkspaceVersion } from './bump-version.ts';
import { backendReleaseAssetNames, documentedCrates, registryPackageCrates, sha256Artifact } from '../lib/release-assets.ts';

const root = resolve(import.meta.dirname, '../..');
const generated = 'src/automation/contracts/generated';
const vendor = 'vendor/tiktools-plugin-sdk';
const automationFiles = [
  'automation-events.schema.json', 'automation-events.ts', 'event-catalog.generated.ts',
  'event-registry.generated.ts', 'index.ts', 'json-value.ts',
];
const contractFiles = ['control-api.json', 'cli-help.json', 'provenance.json'];

function run(program: string, args: string[]): void {
  execFileSync(program, args, { cwd: root, stdio: 'inherit' });
}

function git(...args: string[]): string {
  return execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
}

export async function stageSdk(source: string, destination: string, version: string, sourceCommit: string): Promise<void> {
  const provenance: { packages: Record<string, { file: string; sha256: string }> } = JSON.parse(
    await readFile(join(source, vendor, 'provenance.json'), 'utf8'),
  );
  const packageNames = ['@tiktools/plugin-sdk', '@tiktools/plugin-ui'];
  if (Object.keys(provenance.packages).sort().join(',') !== packageNames.join(',')) {
    throw new Error('Unexpected pinned plugin SDK package inventory');
  }

  const files: Array<[string, string]> = [
    ['LICENSE', 'LICENSE'],
    ['docs/contracts/rust-library-distribution.md', 'README.md'],
    ...automationFiles.map((file): [string, string] => [`${generated}/${file}`, `${generated}/${file}`]),
    ['src/shared/json.ts', 'src/shared/json.ts'],
    ...contractFiles.map((file): [string, string] => [`docs/contracts/${file}`, `control-api/${file}`]),
    [`${vendor}/README.md`, 'plugin-sdk/README.md'],
    [`${vendor}/provenance.json`, 'plugin-sdk/provenance.json'],
  ];
  for (const name of packageNames) {
    const entry = provenance.packages[name];
    if (!entry || !/^[a-zA-Z0-9.-]+\.tgz$/.test(entry.file) || await sha256Artifact(join(source, vendor, entry.file)) !== entry.sha256) {
      throw new Error(`Pinned SDK archive verification failed: ${name}`);
    }
    files.push([`${vendor}/${entry.file}`, `plugin-sdk/${entry.file}`]);
  }
  const checksums: Record<string, string> = {};
  for (const [input, output] of files) {
    const target = join(destination, output);
    await mkdir(resolve(target, '..'), { recursive: true });
    await copyFile(join(source, input), target, constants.COPYFILE_EXCL);
    checksums[output] = await sha256Artifact(target);
  }
  await writeFile(join(destination, 'release-provenance.json'), JSON.stringify({
    applicationVersion: version,
    sourceCommit,
    sha256: checksums,
  }, null, 2) + '\n', { flag: 'wx' });
}

async function main(): Promise<void> {
  if (process.argv.length !== 3 || !process.argv[2]) throw new Error('Expected backend release output directory');
  const output = resolve(process.argv[2]);
  const tag = process.env.RELEASE_TAG;
  if (!tag?.startsWith('v')) throw new Error('RELEASE_TAG must be a v-prefixed SemVer tag');
  const version = normalizeVersion(tag);
  if (tag !== `v${version}` || version !== readWorkspaceVersion(await readFile(join(root, 'Cargo.toml'), 'utf8'))) {
    throw new Error('Release tag and workspace version differ');
  }
  const commit = git('rev-parse', 'HEAD');
  if (git('rev-parse', `${tag}^{commit}`) !== commit || git('status', '--porcelain') !== '') {
    throw new Error('Backend release requires a clean checkout of the exact application tag');
  }
  run(process.execPath, ['scripts/task.ts', 'contracts', '--check']);
  await checkControlContract();

  await mkdir(join(root, 'target'), { recursive: true });
  const work = await mkdtemp(join(root, 'target', 'backend-release-'));
  try {
    const artifacts = join(work, 'artifacts');
    await mkdir(artifacts);
    const target = join(work, 'cargo');
    for (const name of registryPackageCrates) {
      // Cargo verifies the actual standalone package by compiling it.
      run('cargo', ['package', '--locked', '--target-dir', target, '-p', name]);
      const file = `${name}-${version}.crate`;
      await copyFile(join(target, 'package', file), join(artifacts, file));
    }
    run('cargo', ['doc', '--locked', '--no-deps', '--target-dir', target, ...documentedCrates.flatMap(name => ['-p', name])]);
    const sdk = join(work, `tiktools-sdk-${version}`);
    await stageSdk(root, sdk, version, commit);
    run('tar', ['-czf', join(artifacts, `tiktools-sdk-${version}.tar.gz`), '-C', work, basename(sdk)]);
    const docs = join(work, `tiktools-rust-docs-${version}`);
    await cp(join(target, 'doc'), docs, { recursive: true });
    await copyFile(join(root, 'LICENSE'), join(docs, 'LICENSE'));
    run('tar', ['-czf', join(artifacts, `tiktools-rust-docs-${version}.tar.gz`), '-C', work, basename(docs)]);
    await mkdir(output, { recursive: true });
    for (const name of backendReleaseAssetNames(version)) {
      await copyFile(join(artifacts, name), join(output, name), constants.COPYFILE_EXCL);
    }
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}

if (import.meta.main) await main();
