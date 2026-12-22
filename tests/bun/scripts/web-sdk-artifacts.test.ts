import { expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dir, '../../..');
const vendor = 'vendor/tiktools-plugin-sdk';
const names = ['@tiktools/plugin-sdk', '@tiktools/plugin-ui'] as const;
type PackageName = typeof names[number];

test('the release source carries the original pinned SDK bytes', () => {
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

test('published plugin entry points resolve from the installed archives', async () => {
  const sdk = await import('@tiktools/plugin-sdk');
  const ui = await import('@tiktools/plugin-ui');
  expect(sdk.PLUGIN_PROTOCOL_VERSION).toBe(1);
  expect(ui.BROKER_API_VERSION).toBe(1);
  expect(sdk.actionResult('ready').summary).toBe('ready');
  for (const name of names) {
    const pkg: {
      name: string;
      version: string;
      exports: Record<string, string>;
    } =
      JSON.parse(readFileSync(resolve(root, 'node_modules', name, 'package.json'), 'utf8'));
    expect(pkg.name).toBe(name);
    const filename = name.slice(1).replace('/', '-') + '-' + pkg.version + '.tgz';
    expect(readFileSync(resolve(root, vendor, filename)).length).toBeGreaterThan(0);
    for (const [key, target] of Object.entries(pkg.exports)) {
      const specifier = key === '.' ? name : name + key.slice(1);
      expect(Bun.resolveSync(specifier, root).replaceAll('\\', '/')).toEndWith(target.slice(1));
    }
  }
});

test('registry parity requires the exact package, version and archive bytes', async () => {
  const { comparePublication } = await import('../../../scripts/ci/check-plugin-distribution.ts');
  const bytes = Buffer.from('example');
  const name = names[0];
  const version = '1.0.0';
  const dist = { integrity: 'sha512-' + createHash('sha512').update(bytes).digest('base64') };
  const metadata = { name, version, dist };
  expect(comparePublication(name, version, bytes, metadata)).toBe('identical');
  expect(comparePublication(name, '1.1.0', bytes, metadata)).toBe('invalid metadata');
  expect(comparePublication(names[1], version, bytes, metadata)).toBe('invalid metadata');
  expect(comparePublication(name, version, Buffer.from('other'), metadata)).toBe('different archive');
});

test('registry parity also requires a complete byte-identical download from the package path', async () => {
  const { verifyArchive } = await import('../../../scripts/ci/check-plugin-distribution.ts');
  const bytes = Buffer.from('archive');
  const name = names[0];
  const version = '1.0.0';
  const dist = { integrity: 'sha512-' + createHash('sha512').update(bytes).digest('base64') };
  const check = (response: Response) => verifyArchive(name, version, bytes, { name, version, dist }, async url => {
    expect(url.href).toBe('https://registry.npmjs.org/@tiktools/plugin-sdk/-/plugin-sdk-1.0.0.tgz');
    return response;
  });
  expect(await check(new Response(bytes))).toBe('identical');
  expect(await check(new Response('arch'))).toBe('truncated archive');
  expect(await check(new Response('archive!'))).toBe('different archive');
  expect(await check(new Response('altered'))).toBe('different archive');
  expect(await check(new Response(null, { status: 404 }))).toBe('archive unavailable');
});
