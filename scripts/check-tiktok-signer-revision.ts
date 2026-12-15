import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const root = resolve(import.meta.dir, '..');
const lock = JSON.parse(await readFile(resolve(root, 'providers.lock'), 'utf8'));
const expectedRevision = lock.providers.find((p: { id: string }) => p.id === 'org.remakelive.tiktok')?.signerRevision;
if (!/^[0-9a-f]{40}$/.test(expectedRevision)) throw new Error('Missing signer revision in providers.lock');
const cargo = await readFile(resolve(root, 'providers/tiktok/Cargo.toml'), 'utf8');
const requiredCrates = [
  'ttl-sign-core',
  'ttl-live-discovery',
  'ttl-live-events',
  'ttl-live-proto',
  'ttl-live-ws',
  'ttl-sign-headless',
  'ttl-sign-embedded',
];

const mismatches = requiredCrates.flatMap((crate) => {
  const line = cargo.match(new RegExp(`^${crate.replaceAll('-', '\\-')}\\s*=\\s*\\{[^\\n]+$`, 'm'))?.[0];
  const revision = line?.match(/\brev\s*=\s*"([0-9a-f]+)"/)?.[1];
  return revision === expectedRevision ? [] : [`${crate}: ${revision ?? 'missing'}`];
});

if (/^ttl-live-events\s*=\s*\{[^\n]*path\s*=/m.test(cargo)) {
  mismatches.push('ttl-live-events must use upstream, without a local patch');
}

const snapshot = await readFile(resolve(root, 'crates/tiktools-contracts/src/tiktok/descriptor_snapshot.rs'), 'utf8');
if (!snapshot.includes(`const REVISION: &str = "${expectedRevision}";`)) {
  mismatches.push('Refresh the portable descriptor snapshot for the pinned signer');
}
for (const fixture of ['gift', 'chat-inline-emote', 'emote-chat', 'deep-gift']) {
  const app = await readFile(resolve(root, 'crates/tiktools-core/tests/fixtures/live', fixture + '.json'));
  const provider = await readFile(resolve(root, 'providers/tiktok/tests/fixtures/live', fixture + '.json'));
  if (!app.equals(provider)) mismatches.push(`Host fixture differs from provider projection: ${fixture}`);
}

const host = await readFile(resolve(root, 'Cargo.lock'), 'utf8');
if (host.includes('tiktok-signer') || /^name = "(?:ttl-(?:live|sign)-|tiktools-tiktok")/m.test(host)) {
  mismatches.push('Host dependencies must be independent of the TikTok provider and signer');
}

if (mismatches.length) {
  console.error(`tiktok-signer revision check failed (expected ${expectedRevision}):`);
  for (const mismatch of mismatches) console.error(`  ${mismatch}`);
  process.exit(1);
}

console.log(`All ${requiredCrates.length} tiktok-signer crates use ${expectedRevision}.`);
