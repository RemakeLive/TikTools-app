import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import pins from '../tools.lock.json';

export const tools = ['tiktools-toolchain', 'tiktools-utilitycss', 'tiktools-plugin', 'tiktools-plugin-pack', 'tiktools-plugin-stage-native'] as const;
type Tool = typeof tools[number];
const hashes: Record<string, string> = pins.sha256;

export function verifyTool(bytes: Uint8Array, digest: string): void {
  if (createHash('sha256').update(bytes).digest('hex') !== digest) throw new Error('Developer tool SHA-256 mismatch');
}

export function checkToolchainTarget(target: string): void {
  const expected = process.platform === 'linux' ? 'linux-x86_64' : process.platform === 'win32' ? 'windows-x86_64' : undefined;
  if (process.arch !== 'x64' || target !== expected) {
    throw new Error(`Prebuilt toolchain cannot target ${target} on ${process.platform}-${process.arch}. Set RELEASE_TOOLCHAIN_BINARY for cross-packaging.`);
  }
}

/** Opt in explicitly. Never execute a cached binary without checking the committed digest. */
export async function standaloneTool(name: Tool, required = process.env.TIKTOOLS_PREBUILT_TOOLS === '1'): Promise<string | undefined> {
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
  const url = `https://github.com/RemakeLive/TikTools-app/releases/download/${pins.tag}/${asset}`;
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
