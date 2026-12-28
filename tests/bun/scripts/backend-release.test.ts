import { expect, test } from 'bun:test';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { repositoryPath } from '@tests/shared/repository-path.ts';
import { createHash } from 'node:crypto';
import { webSdkRelease, downloadWebSdk } from '@repo/scripts/lib/web-sdk-release.ts';
import { stageSdk } from '@repo/scripts/release/package-backend-release.ts';
import { releaseAssetNames, sha256Artifact, taggedAssetPrefix, writeReleaseChecksums } from '@repo/scripts/lib/release-assets.ts';

const version = '4.7.0';
const sourceCommit = 'a'.repeat(40);

test('recovery uses the tagged installer names and rejects unrecognized products', async () => {
  const source = await mkdtemp(join(tmpdir(), 'release-tag-'));
  try {
    expect(await taggedAssetPrefix(repositoryPath('.'))).toBe('RemakeLive-Studio');
    const config = join(source, 'Packager.toml');
    await writeFile(config, 'product-name = "TikTools"\n');
    const prefix = await taggedAssetPrefix(source);
    expect(releaseAssetNames(version, false, prefix)).toContain('TikTools-4.7.0-x86_64-installer.AppImage');
    await writeFile(config, 'product-name = "Different"\n');
    await expect(taggedAssetPrefix(source)).rejects.toThrow('Unrecognized tagged product name');
  } finally {
    await rm(source, { recursive: true, force: true });
  }
});

test.each([true, false])('checksums cover exactly the release asset inventory (backend=%s)', async backend => {
  const directory = await mkdtemp(join(tmpdir(), 'release-assets-'));
  try {
    const assets = releaseAssetNames(version, backend);
    const expectedAssets = [
      'RemakeLive-Studio-4.7.0-linux-x86_64-installer.deb',
      'RemakeLive-Studio-4.7.0-linux-x86_64.tar.gz',
      'RemakeLive-Studio-4.7.0-windows-x86_64-installer.exe',
      'RemakeLive-Studio-4.7.0-windows-x86_64.zip',
      'RemakeLive-Studio-4.7.0-x86_64-installer.AppImage',
    ];
    if (backend) expectedAssets.push(
      'tiktools-aggregation-4.7.0.crate',
      'tiktools-competitions-4.7.0.crate',
      'tiktools-rust-docs-4.7.0.tar.gz',
      'tiktools-sdk-4.7.0.tar.gz',
    );
    expect(assets).toEqual(expectedAssets);
    for (const asset of assets) {
      await writeFile(join(directory, asset), asset);
    }
    await writeReleaseChecksums(directory, version, backend);
    const sums = await readFile(join(directory, 'SHA256SUMS.txt'), 'utf8');
    const expected = await Promise.all(assets.map(async asset => `${await sha256Artifact(join(directory, asset))}  ${asset}\n`));
    expect(sums).toBe(expected.join(''));
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('release checksum generation rejects missing and extra assets and empty archives', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'release-assets-'));
  try {
    const assets = releaseAssetNames(version, true);
    const first = assets[0];
    if (!first) throw new Error('Expected release assets');
    for (const asset of assets.slice(1)) {
      await writeFile(join(directory, asset), asset);
    }
    await expect(writeReleaseChecksums(directory, version, true)).rejects.toThrow('inventory mismatch');
    await writeFile(join(directory, first), '');
    await expect(writeReleaseChecksums(directory, version, true)).rejects.toThrow('Invalid release artifact');
    await writeFile(join(directory, first), first);
    await writeFile(join(directory, 'unexpected.txt'), 'unexpected');
    await expect(writeReleaseChecksums(directory, version, true)).rejects.toThrow('inventory mismatch');
    expect(await readdir(directory)).not.toContain('SHA256SUMS.txt');
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('staged SDK includes byte-exact pinned plugin distributions and generated contract files', async () => {
  const destination = await mkdtemp(join(tmpdir(), 'release-sdk-'));
  try {
    const release = await webSdkRelease(repositoryPath('.'));
    const archives = release.map(asset => {
      const bytes = new TextEncoder().encode(asset.name);
      return { ...asset, bytes, sha256: createHash('sha256').update(bytes).digest('hex') };
    });
    await stageSdk(repositoryPath('.'), destination, version, sourceCommit, async () => archives);
    for (const archive of archives) {
      expect(await readFile(join(destination, 'plugin-sdk', archive.file), 'utf8')).toBe(archive.name);
    }
    const manifest: {
      applicationVersion: string;
      sourceCommit: string;
      sha256: Record<string, string>;
    } =
      JSON.parse(await readFile(join(destination, 'release-provenance.json'), 'utf8'));
    expect(manifest.applicationVersion).toBe(version);
    expect(manifest.sourceCommit).toBe(sourceCommit);
    const contracts = join(destination, 'src/automation/contracts');
    expect(await readdir(contracts)).toEqual(['generated']);
    expect(await readdir(join(contracts, 'generated'))).toHaveLength(7);
    const { GENERATED_EVENT_REGISTRY } = await import(join(contracts, 'generated/event-registry.generated.ts'));
    const { BUILTIN_EVENT_TYPES } = await import(join(contracts, 'generated/event-catalog.generated.ts'));
    expect(Object.keys(GENERATED_EVENT_REGISTRY.events)).toEqual(BUILTIN_EVENT_TYPES);
    expect(GENERATED_EVENT_REGISTRY).not.toHaveProperty('legacyInputs');
    const generatedJson = join(destination, 'src/automation/contracts/generated/json-value.ts');
    const sharedJson = '../../../shared/json.ts';
    expect(await readFile(generatedJson, 'utf8')).toContain(sharedJson);
    expect(await readFile(resolve(dirname(generatedJson), sharedJson), 'utf8'))
      .toBe(await readFile(repositoryPath('src/shared/json.ts'), 'utf8'));
    expect((await readdir(join(destination, 'control-api'))).sort()).toEqual(['cli-help.json', 'control-api.json', 'provenance.json']);
    expect(Object.keys(manifest.sha256)).toHaveLength(17);
    for (const [file, hash] of Object.entries(manifest.sha256)) {
      expect(await sha256Artifact(join(destination, file)), file).toBe(hash);
    }
  } finally {
    await rm(destination, { recursive: true, force: true });
  }
});

test('historical SDK pins resolve to the current release assets without trusting other owners', async () => {
  const source = await mkdtemp(join(tmpdir(), 'release-sdk-history-'));
  try {
    await mkdir(join(source, 'contracts'));
    const path = join(source, 'contracts/web-sdk.json');
    const pins = JSON.parse(await readFile(repositoryPath('contracts/web-sdk.json'), 'utf8'));
    expect(pins.repository).toBe('https://github.com/RemakeLive/remakelive-studio-plugin-sdk');
    const previous = 'https://github.com/RemakeLive/tiktools-plugin-sdk';
    await writeFile(path, JSON.stringify({ ...pins, repository: previous }));
    const published = await webSdkRelease(repositoryPath('.'));
    expect(await webSdkRelease(source)).toEqual(published);
    for (const asset of published) expect(asset.url.startsWith(pins.repository + '/releases/download/')).toBe(true);
    await writeFile(path, JSON.stringify({ ...pins, repository: previous.replace('RemakeLive', 'other') }));
    await expect(webSdkRelease(source)).rejects.toThrow('Unexpected pinned plugin SDK release');
  } finally {
    await rm(source, { recursive: true, force: true });
  }
});

test('SDK rejects a pinned package archive with the wrong bytes before staging', async () => {
  const source = await mkdtemp(join(tmpdir(), 'release-sdk-source-'));
  try {
    const destination = join(source, 'staged');
    const corrupt = (root: string) => downloadWebSdk(root, async () => new Response('wrong package bytes'));
    await expect(stageSdk(repositoryPath('.'), destination, version, sourceCommit, corrupt)).rejects.toThrow('archive verification failed');
    expect(await readdir(source)).toEqual([]);
  } finally {
    await rm(source, { recursive: true, force: true });
  }
});

test('the registry sparse index returns only the checksum for the requested version', async () => {
  const { publishedChecksum } = await import('@repo/scripts/release/publish-backend-crates.ts');
  const checksum = 'b'.repeat(64);
  const name = 'tiktools-aggregation';
  const request = async (url: string) => {
    expect(url).toBe('https://index.crates.io/ti/kt/tiktools-aggregation');
    return new Response([
      JSON.stringify({ vers: '4.6.0', cksum: 'c'.repeat(64) }),
      JSON.stringify({ vers: version, cksum: checksum }),
    ].join('\n'));
  };
  expect(await publishedChecksum(name, version, request)).toBe(checksum);
  expect(await publishedChecksum(name, '4.8.0', request)).toBeUndefined();
  expect(await publishedChecksum(name, version, async () => new Response(null, { status: 404 }))).toBeUndefined();
  await expect(publishedChecksum(name, version, async () => new Response(null, { status: 503 }))).rejects.toThrow('Registry lookup failed');
  const invalid = async () => new Response(JSON.stringify({ vers: version, cksum: 'invalid' }));
  await expect(publishedChecksum(name, version, invalid)).rejects.toThrow('Invalid registry checksum');
});

test('registry recovery verifies both crate archives against the published checksum manifest', async () => {
  const { verifiedRegistryChecksums } = await import('@repo/scripts/release/publish-backend-crates.ts');
  const directory = await mkdtemp(join(tmpdir(), 'release-crates-'));
  try {
    const assets = releaseAssetNames(version, true).filter(name => name.endsWith('.crate'));
    expect(assets).toHaveLength(2);
    for (const asset of assets) await writeFile(join(directory, asset), asset);
    const sums = await Promise.all(assets.map(async asset => `${await sha256Artifact(join(directory, asset))}  ${asset}\n`));
    const manifest = join(directory, 'SHA256SUMS.txt');
    await writeFile(manifest, sums.join(''));
    expect((await verifiedRegistryChecksums(directory, version)).size).toBe(2);
    const first = assets[0];
    if (!first) throw new Error('Expected a crate archive');
    await writeFile(join(directory, first), 'changed package');
    await expect(verifiedRegistryChecksums(directory, version)).rejects.toThrow('Mismatched release checksum');
    await writeFile(join(directory, first), first);
    await writeFile(manifest, sums.slice(1).join(''));
    await expect(verifiedRegistryChecksums(directory, version)).rejects.toThrow('Missing release checksum');
    await writeFile(manifest, sums.concat(sums).join(''));
    await expect(verifiedRegistryChecksums(directory, version)).rejects.toThrow('Ambiguous release checksum');
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('registry job opts in from the release repository destination and recovers public assets', async () => {
  const workflow = await Bun.file(repositoryPath('.github/workflows/release.yml')).text();
  const job = workflow.split('\n  publish-crates:\n')[1];
  if (!job) throw new Error('Missing registry publication job');
  expect(job).toContain("vars.PUBLISH_RUST_CRATES == 'true'");
  expect(job).toContain("github.repository == 'RemakeLive/remakelive-studio'");
  expect(job).toContain('!cancelled()');
  expect(job).toContain("needs.version.result == 'success'");
  expect(job).toContain("needs.publish.outputs.release_promoted == 'true'");
  expect(workflow).toContain("release_promoted: ${{ steps.promote.outputs.published }}");
  expect(job).toContain("GH_TOKEN: ${{ github.token }}");
  expect(job).toContain('.isDraft == false and .isPrerelease == false');
  expect(job).toContain('"$GITHUB_SHA"');
  expect(job).toContain('gh release download');
  expect(job).toContain('--pattern SHA256SUMS.txt');
  expect(job).toContain('--pattern "tiktools-aggregation-$version.crate"');
  expect(job).toContain('--pattern "tiktools-competitions-$version.crate"');
  expect(job.indexOf('.isDraft == false')).toBeLessThan(job.indexOf('gh release download'));
  expect(job).not.toContain('actions/download-artifact');
});
