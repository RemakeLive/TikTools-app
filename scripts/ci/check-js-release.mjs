// Compare public release metadata with the Cargo-pinned client's signed inventory.
// The client build script remains responsible for verifying the signature and binary.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

export function checkRelease(release, read) {
  const [tag, ...rows] = read('runtimes.lock').trim().split('\n');
  if (!/^v\d+\.\d+\.\d+$/.test(tag) || release.tag_name !== tag || release.draft || release.prerelease) {
    throw new Error('Expected a stable release matching runtimes.lock');
  }
  const match = (name, digest) => {
    const assets = release.assets.filter(asset => asset.name === name);
    if (assets.length !== 1 || assets[0].digest !== 'sha256:' + digest) {
      throw new Error('Missing, ambiguous or changed release asset ' + name);
    }
  };
  for (const name of ['runtime.pub', 'runtimes.lock', 'runtimes.lock.minisig']) {
    match(name, createHash('sha256').update(read(name)).digest('hex'));
  }
  const targets = new Set();
  for (const row of rows) {
    const [target, asset, digest, extra] = row.split(/\s+/);
    if (extra || !asset?.startsWith(target + '-') || !/^[a-f0-9]{64}$/.test(digest) || targets.has(target)) {
      throw new Error('Invalid runtime inventory');
    }
    match(asset, digest);
    targets.add(target);
  }
  if (!targets.size) throw new Error('Empty runtime inventory');
  return { tag, targets: [...targets] };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const metadata = execFileSync('cargo', ['metadata', '--locked', '--offline', '--format-version=1'], {
    encoding: 'utf8', maxBuffer: 64 * 1024 * 1024,
  });
  const clients = JSON.parse(metadata).packages.filter(pkg => pkg.name === 'tiktools-js-client');
  if (clients.length !== 1) throw new Error('Expected one locked JS client');
  const root = dirname(clients[0].manifest_path);
  const result = checkRelease(JSON.parse(readFileSync(0, 'utf8')),
    name => readFileSync(join(root, name), 'utf8').replaceAll('\r\n', '\n'));
  console.log(JSON.stringify(result));
}
