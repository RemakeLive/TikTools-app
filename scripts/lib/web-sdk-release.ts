import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

const repository = 'https://github.com/RemakeLive/remakelive-studio-plugin-sdk';
const historicalRepository = 'https://github.com/RemakeLive/tiktools-plugin-sdk';
const names = ['@tiktools/plugin-sdk', '@tiktools/plugin-ui'] as const;
type Archive = { tag: string; revision: string; file: string; sha256: string };
type Release = {
  repository: string;
  packages: Record<typeof names[number], Archive>;
};

export async function webSdkRelease(source: string) {
  const release: Release = JSON.parse(await readFile(join(source, 'contracts/web-sdk.json'), 'utf8'));
  // Recovery reads archived pins but always fetches from the current project.
  if ((release.repository !== repository && release.repository !== historicalRepository)
    || Object.keys(release.packages).sort().join(',') !== names.join(',')) {
    throw new Error('Unexpected pinned plugin SDK release');
  }
  return names.map(name => {
    const { tag, revision, file, sha256 } = release.packages[name];
    const version = name === '@tiktools/plugin-sdk'
      ? /^plugin-sdk-v(\d+\.\d+\.\d+)$/.exec(tag)?.[1]
      : /^web-sdk-v\d+\.\d+\.\d+-ui-v(\d+\.\d+\.\d+)$/.exec(tag)?.[1];
    const expected = name.slice(1).replace('/', '-') + '-' + version + '.tgz';
    if (!version || file !== expected || !/^[0-9a-f]{40}$/.test(revision) || !/^[0-9a-f]{64}$/.test(sha256)) {
      throw new Error('Invalid SDK asset for ' + name);
    }
    return { name, file, sha256, url: repository + '/releases/download/' + tag + '/' + file };
  });
}

export async function downloadWebSdk(source: string, request = (url: string) =>
  fetch(url, { signal: AbortSignal.timeout(30_000) })) {
  const archives = await webSdkRelease(source);
  return Promise.all(archives.map(async asset => {
    const response = await request(asset.url);
    if (!response.ok) throw new Error(asset.name + ' download failed with HTTP ' + response.status);
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (createHash('sha256').update(bytes).digest('hex') !== asset.sha256) {
      throw new Error('Pinned SDK archive verification failed: ' + asset.name);
    }
    return { ...asset, bytes };
  }));
}
