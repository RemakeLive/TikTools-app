import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

interface Package {
  name: string;
  version: string;
  source?: string;
  dependencies?: string[];
}

const root = resolve(import.meta.dir, '../../..');
const read = (path: string) => readFileSync(resolve(root, path), 'utf8');
const lock: { package: Package[] } = JSON.parse(JSON.stringify(Bun.TOML.parse(read('Cargo.lock'))));

function unique(name: string) {
  const matches = lock.package.filter(pkg => pkg.name === name);
  const [pkg] = matches;
  if (!pkg || matches.length !== 1) throw new Error(`Expected one locked identity for ${name}, got ${matches.length}`);
  return pkg;
}

function sameRevision(names: string[], repository: string) {
  const sources = new Set(names.map(name => unique(name).source));
  expect(sources.size).toBe(1);
  const [source] = sources;
  if (!source) throw new Error('Expected external Git source');
  const url = new URL(source);
  expect(url.host).toBe('github.com');
  expect(url.pathname.replace(/\.git$/, '')).toBe('/RemakeLive/' + repository);
  expect(url.searchParams.get('rev')).toMatch(/^[a-f0-9]{40}$/);
  expect(url.hash).toBe('#' + url.searchParams.get('rev'));
}

test('the process SDK and host share one versioned plugin API identity', () => {
  sameRevision(['tiktools-plugin-api', 'tiktools-plugin-sdk', 'tiktools-plugin-store'], 'tiktools-plugin-sdk');
  expect(unique('tiktools-plugin-sdk').dependencies).toContain('tiktools-plugin-api');
});

test('the embedded loader and application use the same JS client and protocol', () => {
  sameRevision(['tiktools-js-client', 'tiktools-js-abi', 'tiktools-js-protocol'], 'tiktools-js-runtime');
  for (const consumer of ['tiktools-core', 'tiktools-plugin-loader']) {
    expect(unique(consumer).dependencies).toContain('tiktools-js-client');
  }
});

test('the host client matches the Rust host and the headless dependency graph excludes GUI crates', () => {
  sameRevision(['remakelive-host', 'remakelive-webview', 'remakelive-native', 'remakelive-keyring'], 'host-runtime');
  const client: Package = JSON.parse(read('node_modules/@remakelive/host/package.json'));
  expect(client.version).toBe(unique('remakelive-host').version);
  expect(client.version).toBe(unique('remakelive-webview').version);
  const visited = new Set<string>();
  function visit(pkg: Package) {
    const key = pkg.name + ' ' + pkg.version;
    if (visited.has(key)) return;
    visited.add(key);
    expect(['gtk', 'wry', 'tiktools-core', 'remakelive-webview']).not.toContain(pkg.name);
    for (const reference of pkg.dependencies ?? []) {
      const [name, version] = reference.split(' ');
      const deps = lock.package.filter(p => p.name === name && (!version || p.version === version));
      expect(deps.length).toBeGreaterThan(0);
      deps.forEach(visit);
    }
  }
  visit(unique('remakelive-host'));
});

test('workspace uploads and contract fixtures use the same backend revision', () => {
  sameRevision(['cloud-client', 'cloud-contracts'], 'RemakeBackend');
  expect(unique('cloud-client').dependencies).toContain('cloud-contracts');
  expect(unique('tiktools-cloud-sync').dependencies).toContain('cloud-client');
});

test('the application and plugins load the signed JS client without rebuilding the engine', () => {
  const engines = lock.package.filter(pkg => /^(?:rquickjs|libquickjs)(?:-|$)/.test(pkg.name));
  expect(engines.map(pkg => pkg.name)).toEqual([]);
});

test('the desktop workspace no longer resolves either legacy UI wrapper', () => {
  expect(lock.package.filter(pkg => pkg.name === 'winit' || pkg.name === 'wry')).toEqual([]);
  const desktop = unique('tiktools-desktop');
  expect(desktop.dependencies).toContain('remakelive-webview');
});

test('the desktop uses only the native OS credential adapter', () => {
  expect(unique('cloud-client').dependencies).toContain('remakelive-keyring');
  const legacy = ['keyring-core', 'dbus-secret-service-keyring-store',
    'apple-native-keyring-store', 'windows-native-keyring-store'];
  expect(lock.package.filter(pkg => legacy.includes(pkg.name))).toEqual([]);
});
