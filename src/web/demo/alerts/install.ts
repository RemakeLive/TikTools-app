import { webEntry } from '@tiktools/plugin-sdk/web';
import { pluginId, stageManifest } from '@tiktools/stage-alerts';
import { canonicalJson } from '@/shared/lib/canonical-json.ts';
import { stageDigest, stageVersion, stageSize, stageWebVersion } from './release.ts';

declare const __STAGE_ARCHIVE__: string;

export function matchesStageManifest(manifest: Record<string, unknown>): boolean {
  if (manifest.version !== stageVersion || stageManifest.version !== stageWebVersion) return false;
  // The archive predates the repository rename. Everything else, including
  // permissions, UI entry points and actions, must match the browser package.
  const contract = { ...manifest, version: stageManifest.version, repository: stageManifest.repository };
  return canonicalJson(contract) === canonicalJson(stageManifest);
}

export async function installStage() {
  return unpackStage(Uint8Array.from(atob(__STAGE_ARCHIVE__), c => c.charCodeAt(0)));
}

async function sha256(bytes: Uint8Array<ArrayBuffer>) {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
}

// This is deliberately limited to the pinned, deflated release layout.
// Verify the entire file before interpreting any ZIP offsets or HTML.
export async function unpackStage(bytes: Uint8Array<ArrayBuffer>) {
  const hash = Array.from(await sha256(bytes), n => n.toString(16).padStart(2, '0')).join('');
  if (bytes.length !== stageSize || hash !== stageDigest) throw new Error('Stage archive mismatch');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const decoder = new TextDecoder('utf-8', { fatal: true });
  const files = new Map<string, Uint8Array<ArrayBuffer>>();
  for (let offset = 0; view.getUint32(offset, true) === 0x04034b50;) {
    if (view.getUint16(offset + 6, true) || view.getUint16(offset + 8, true) !== 8) throw new Error('Unexpected ZIP format');
    const name = offset + 30;
    const end = name + view.getUint16(offset + 26, true);
    const start = end + view.getUint16(offset + 28, true);
    offset = start + view.getUint32(offset + 18, true);
    files.set(decoder.decode(bytes.subarray(name, end)), bytes.subarray(start, offset));
  }
  async function read(path: string) {
    const file = files.get(pluginId + '/' + path);
    if (!file) throw new Error('Missing Stage asset');
    const stream = new Blob([file]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Response(stream).text();
  }
  const manifest = JSON.parse(await read('plugin.json'));
  const entry = webEntry(manifest);
  if (entry !== 'ui/dist/index.html' || !matchesStageManifest(manifest)) {
    throw new Error('Unexpected Stage manifest');
  }
  await read(entry);
  return entry;
}
