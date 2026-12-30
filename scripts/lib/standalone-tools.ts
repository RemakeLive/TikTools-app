import { sha256Bytes } from './fs-artifacts.ts';
import { randomUUID } from 'node:crypto';
import { realpath, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import pins from '../tools.lock.json';

export const tools = ['tiktools-toolchain', 'tiktools-utilitycss', 'tiktools-plugin', 'tiktools-plugin-pack', 'tiktools-plugin-stage-native'] as const;
type Tool = typeof tools[number];
const hashes: Record<string, string> = pins.sha256;

export function verifyTool(bytes: Uint8Array, digest: string): void {
  if (sha256Bytes(bytes) !== digest) throw new Error('Developer tool SHA-256 mismatch');
}

export function checkToolchainTarget(target: string): void {
  const expected = process.platform === 'linux' ? 'linux-x86_64' : process.platform === 'win32' ? 'windows-x86_64' : undefined;
  if (process.arch !== 'x64' || target !== expected) {
    throw new Error(`Prebuilt toolchain cannot target ${target} on ${process.platform}-${process.arch}. Set RELEASE_TOOLCHAIN_BINARY for cross-packaging.`);
  }
}

export const toolchainManifest = resolve(process.env.TIKTOOLS_TOOLCHAIN_REPO || join(import.meta.dir, '../../../tiktools-toolchain'), 'Cargo.toml');
export const usePrebuilt = process.env.TIKTOOLS_PREBUILT_TOOLS === '1' ||
  (process.env.TIKTOOLS_PREBUILT_TOOLS !== '0' && process.arch === 'x64' && ['linux', 'win32'].includes(process.platform));

export async function pluginCompiler(profile: 'debug' | 'release' = 'debug'): Promise<string> {
  if (profile === 'debug' && process.env.TIKTOOLS_TOOLCHAIN_BIN) return realpath(process.env.TIKTOOLS_TOOLCHAIN_BIN);
  const downloaded = await standaloneTool('tiktools-toolchain');
  if (downloaded) return downloaded;
  const target = resolve(import.meta.dir, '../../target/tools/source');
  execFileSync('cargo', ['build', ...(profile === 'release' ? ['--release'] : []), '--locked', '--manifest-path', toolchainManifest, '--target-dir', target, '-p', 'tiktools-toolchain'],
    { stdio: ['ignore', 'inherit', 'inherit'] });
  return join(target, profile, process.platform === 'win32' ? 'tiktools-toolchain.exe' : 'tiktools-toolchain');
}

/** Never execute a cached binary without checking the committed digest. */
export async function standaloneTool(name: Tool, required = usePrebuilt): Promise<string | undefined> {
  if (!required) return undefined;
  const suffix = process.platform === 'win32' ? '.exe' : '';
  const asset = `${name}-${process.platform}-${process.arch}${suffix}`;
  const digest = hashes[asset];
  if (!digest || !/^[a-f0-9]{64}$/.test(digest)) throw new Error(`No pinned release for ${asset}`);
  const path = join(import.meta.dir, '../../target/tools', pins.tag, asset);
  const cached = await readFile(path).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== 'ENOENT') throw error;
    return undefined;
  });
  if (cached) {
    verifyTool(cached, digest);
    return path;
  }
  const url = `https://github.com/${pins.repository}/releases/download/${pins.tag}/${asset}`;
  const result = await fetch(url, { signal: AbortSignal.timeout(120_000) });
  if (!result.ok) throw new Error(`Cannot download ${asset} (HTTP ${result.status})`);
  const data = new Uint8Array(await result.arrayBuffer());
  verifyTool(data, digest);
  await mkdir(dirname(path), { recursive: true });
  const temp = path + '.' + randomUUID();
  try {
    await writeFile(temp, data, { flag: 'wx', mode: 0o755 });
    await rename(temp, path);
  } finally {
    await rm(temp, { force: true });
  }
  return path;
}
