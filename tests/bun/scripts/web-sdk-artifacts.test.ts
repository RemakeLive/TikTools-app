import { expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { devkitBinary } from '../../../scripts/lib/devkit.ts';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dir, '../../..');
const vendor = 'vendor/tiktools-plugin-sdk';
const names = ['@tiktools/plugin-sdk', '@tiktools/plugin-ui'] as const;
type PackageName = typeof names[number];

test('the release source carries the original pinned SDK bytes', async () => {
  interface Archive {
    file: string;
    sha256: string;
  }
  const provenance: {
    revision: string;
    packages: Record<PackageName, Archive>;
  } = JSON.parse(readFileSync(resolve(root, vendor, 'provenance.json'), 'utf8'));
  const manifest: { devDependencies: Record<PackageName, string> } =
    JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'));
  const lock: { packages: Record<PackageName, [string, unknown, string]> } = JSON.parse(
    JSON.stringify(Bun.JSONC.parse(readFileSync(resolve(root, 'bun.lock'), 'utf8'))),
  );
  const binary = await devkitBinary(root);
  const temp = mkdtempSync(resolve(tmpdir(), 'sdk-scaffold-'));
  try {
    const dir = resolve(temp, 'example');
    execFileSync(binary, ['new', 'example.sdk', '--template', 'napi-vm-ts', '--dir', dir]);
    const scaffold = readFileSync(resolve(dir, 'package.json'), 'utf8');
    const sdk = provenance.packages['@tiktools/plugin-sdk'];
    expect(scaffold).toContain(`/tiktools-plugin-sdk/${provenance.revision}/distribution/${sdk.file}`);
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }

  expect(provenance.revision).toMatch(/^[a-f0-9]{40}$/u);
  expect(Object.keys(provenance.packages).sort()).toEqual([...names].sort());
  for (const name of names) {
    const { file, sha256 } = provenance.packages[name];
    const path = `${vendor}/${file}`;
    const archive = readFileSync(resolve(root, path));
    const integrity = createHash('sha512').update(archive).digest('base64');
    expect(createHash('sha256').update(archive).digest('hex')).toBe(sha256);
    expect(manifest.devDependencies[name]).toBe(`file:${path}`);
    expect(lock.packages[name][0]).toBe(`${name}@${path}`);
    expect(lock.packages[name][2]).toBe(`sha512-${integrity}`);
  }
});
