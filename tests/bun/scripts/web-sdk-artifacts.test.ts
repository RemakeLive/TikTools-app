import { expect, test } from 'bun:test';
import { downloadWebSdk, webSdkRelease } from '@repo/scripts/lib/web-sdk-release.ts';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dir, '../../..');
const names = ['@tiktools/plugin-sdk', '@tiktools/plugin-ui'] as const;
type PackageName = typeof names[number] | '@tiktools/plugin-ui-host';

test('the manifest and lockfile pin the GitHub release assets with integrity hashes', async () => {
  const manifest: { devDependencies: Record<PackageName, string> } =
    JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'));
  const lock: { packages: Record<PackageName, [string, unknown, string]> } = JSON.parse(
    JSON.stringify(Bun.JSONC.parse(readFileSync(resolve(root, 'bun.lock'), 'utf8'))),
  );
  const ui = JSON.parse(readFileSync(resolve(root, 'node_modules/@tiktools/plugin-ui/package.json'), 'utf8'));
  const base = 'https://github.com/RemakeLive/remakelive-studio-plugin-sdk/releases/download/';
  const host = {
    name: '@tiktools/plugin-ui-host',
    url: base + 'web-host-v' + ui.version + '/tiktools-plugin-ui-host-' + ui.version + '.tgz',
  } as const;
  for (const { name, url } of [...await webSdkRelease(root), host]) {
    expect(manifest.devDependencies[name]).toBe(url);
    expect(lock.packages[name][0]).toBe(name + '@' + url);
    expect(lock.packages[name][2]).toMatch(/^sha512-[A-Za-z0-9+/]{86}==$/);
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
      exports: Record<string, string | { import: string, types: string }>;
    } =
      JSON.parse(readFileSync(resolve(root, 'node_modules', name, 'package.json'), 'utf8'));
    expect(pkg.name).toBe(name);
    const filename = name.slice(1).replace('/', '-') + '-' + pkg.version + '.tgz';
    expect((await webSdkRelease(root)).find(asset => asset.name === name)?.file).toBe(filename);
    for (const [key, target] of Object.entries(pkg.exports)) {
      const specifier = key === '.' ? name : name + key.slice(1);
      const entry = typeof target === 'string' ? target : target.import;
      if (typeof target !== 'string') {
        const declaration = resolve(root, 'node_modules', name, target.types);
        const map = JSON.parse(readFileSync(declaration + '.map', 'utf8'));
        expect(readFileSync(declaration, 'utf8')).toContain('sourceMappingURL');
        for (const source of map.sources) {
          expect(readFileSync(resolve(declaration, '..', source), 'utf8').length).toBeGreaterThan(0);
        }
      }
      expect(Bun.resolveSync(specifier, root).replaceAll('\\', '/')).toEndWith(entry.slice(1));
    }
  }
});

test('release verification rejects missing, truncated or altered uploads', async () => {
  const missing = async () => new Response(null, { status: 404 });
  await expect(downloadWebSdk(root, missing)).rejects.toThrow('HTTP 404');
  for (const bytes of ['', 'unexpected content']) {
    await expect(downloadWebSdk(root, async () => new Response(bytes))).rejects.toThrow('verification failed');
  }
});
