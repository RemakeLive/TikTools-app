import { lstat, mkdtemp, readFile, readdir, rename, rm, rmdir } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';

import { checkoutProvider } from '../lib/checkout-provider.ts';

const app = resolve(import.meta.dir, '../..');
const providerDirectory = join(app, 'providers/tiktok');
async function verifyDestination(path: string): Promise<boolean> {
  const info = await lstat(path).catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') return undefined;
    throw error;
  });
  if (!info) return false;
  if (!info.isDirectory() || (await readdir(path)).length !== 0) {
    throw new Error('provider export destination must be new or empty');
  }
  return true;
}

/** Export a relocatable workspace with only the TikTok provider and its locked dependencies. */
export async function exportTikTokProvider(destination: string, checkoutTimeoutMs?: number): Promise<void> {
  const path = resolve(destination);
  await verifyDestination(path);
  const temporary = await mkdtemp(join(dirname(path), '.tiktools-provider-export-'));
  try {
    checkoutProvider(app, temporary, checkoutTimeoutMs);
    await rm(join(temporary, '.git'), { recursive: true });
    for (const fixture of ['gift', 'chat-inline-emote', 'emote-chat', 'deep-gift']) {
      const host = await readFile(join(app, 'crates/tiktools-core/tests/fixtures/live', fixture + '.json'));
      const provider = await readFile(join(temporary, 'tests/fixtures/live', fixture + '.json'));
      if (!host.equals(provider)) throw new Error('Host fixture differs from provider projection: ' + fixture);
    }
    const bundled = await Bun.file(join(providerDirectory, 'provider.json')).json();
    const upstream = await Bun.file(join(temporary, 'provider.json')).json();
    if (JSON.stringify(bundled) !== JSON.stringify(upstream)) throw new Error('Bundled provider manifest differs from upstream');
    if (await verifyDestination(path)) await rmdir(path);
    await rename(temporary, path);
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  if (args.length !== 1 || !args[0]) {
    throw new Error('usage: bun scripts/release/export-tiktok-provider.ts <new-or-empty-dir>');
  }
  await exportTikTokProvider(args[0]);
  console.log(`Exported the TikTok provider to ${resolve(args[0])}`);
}
