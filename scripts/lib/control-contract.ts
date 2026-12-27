import { standaloneRustTest } from './contract-inputs.mjs';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
const root = resolve(import.meta.dirname, '../..');
export const digest = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');
// Cargo publishes these fields as package metadata; the RPC and CLI generators
// do not read them. Keep feature/dependency/target and all other data in scope.
const presentationMetadata = ['repository', 'homepage', 'documentation', 'description', 'authors', 'readme', 'keywords', 'categories', 'publish'];

function sortToml(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortToml);
  if (value === null || typeof value !== 'object' || value instanceof Date) return value;
  return Object.fromEntries(Object.entries(value).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)
    .map(([key, item]) => [key, sortToml(item)]));
}

export function contractManifestInput(source: string): Uint8Array {
  const manifest = Bun.TOML.parse(source) as { package?: Record<string, unknown> };
  if (manifest.package) {
    for (const field of presentationMetadata) delete manifest.package[field];
  }
  return Buffer.from(JSON.stringify(sortToml(manifest)));
}

export async function contractSources(): Promise<Record<string, string>> {
  // Registry schemas also embed core/plugin/remote types. Conservatively track
  // Rust source changes rather than silently shipping stale generated tables.
  // Keep crate manifests, but exclude the workspace lockfile/root manifest:
  // Dependabot bumps otherwise require regenerating this docs contract even
  // when no RPC/CLI source or crate feature surface changed.
  const paths = execFileSync('git', ['ls-files', 'crates'], { cwd: root, encoding: 'utf8' }).trim().split('\n').filter((path) => (path.endsWith('.rs') && !standaloneRustTest(path)) || path.endsWith('Cargo.toml'));
  const manifest = Bun.TOML.parse(await readFile(resolve(root, 'Cargo.toml'), 'utf8')) as {
    workspace: { dependencies: Record<string, { git?: string; rev?: string }> };
  };
  const dependencies = ['cloud-client', 'remakelive-host', 'remakelive-webview', 'remakelive-native', 'tiktools-plugin-api',
    'tiktools-js-client', 'tiktools-plugin-loader', 'tiktools-plugin-registry', 'tiktools-plugin-package', 'tiktools-plugin-installer', 'tiktools-toolchain-contract',
    'tiktools-live', 'tiktools-provider-api', 'tiktools-provider-sdk'];
  const pins = dependencies.map(name => {
    const { git, rev } = manifest.workspace.dependencies[name] ?? {};
    if (!git || !rev) throw new Error(`${name} must name a pinned Git revision.`);
    return [`git:${name}`, digest(Buffer.from(`${git}#${rev}`))];
  });
  const sources = await Promise.all(paths.sort().map(async (path) => {
    const bytes = await readFile(resolve(root, path));
    // Hash the checked-in text representation, not the platform checkout's EOLs.
    const source = bytes.toString('utf8').replaceAll('\r\n', '\n');
    const normalized = path.endsWith('/Cargo.toml') ? contractManifestInput(source) : Buffer.from(source);
    return [path, digest(normalized)];
  }));
  // The SDK supplies types to the generated registry from outside the workspace.
  return Object.fromEntries([...sources, ...pins]);
}
export async function checkControlContract(): Promise<void> {
  const provenance = JSON.parse(await readFile(resolve(root, 'contracts/provenance.json'), 'utf8')) as { schemaSha256: string; cliHelpSha256?: string; sources: Record<string, string> };
  const staleCliHelp = provenance.cliHelpSha256 !== digest(await readFile(resolve(root, 'contracts/cli-help.json')));
  if (provenance.schemaSha256 !== digest(await readFile(resolve(root, 'contracts/control-api.json'))) || staleCliHelp || JSON.stringify(provenance.sources) !== JSON.stringify(await contractSources())) throw new Error('The versioned RPC/CLI reference is stale. Regenerate with bun scripts/build/regenerate-control.ts after changing Rust sources. Normal site builds do not run Cargo.');
}
