import { webEntry } from '@tiktools/plugin-sdk/web';
import { pluginId, stageManifest } from '@tiktools/stage-alerts';
import { stageDigest, stageVersion, stageSize, stageScriptHash } from './release.ts';

declare const __STAGE_ARCHIVE__: string;
declare const __STAGE_BRIDGE__: string;

export async function installStage() {
  return unpackStage(Uint8Array.from(atob(__STAGE_ARCHIVE__), c => c.charCodeAt(0)), __STAGE_BRIDGE__);
}

async function sha256(bytes: Uint8Array<ArrayBuffer>) {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
}

// This is deliberately limited to the pinned, deflated release layout.
// Verify the entire file before interpreting any ZIP offsets or HTML.
export async function unpackStage(bytes: Uint8Array<ArrayBuffer>, bridge: string) {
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
  if (entry !== 'ui/dist/index.html'
    || manifest.id !== pluginId || manifest.version !== stageVersion || stageManifest.version !== stageVersion) {
    throw new Error('Unexpected Stage manifest');
  }
  const html = await read(entry);
  const js = html.match(/<script type="module" crossorigin src="\.\/(assets\/[\w-]+\.js)"><\/script>/);
  const css = html.match(/<link rel="stylesheet" crossorigin href="\.\/(assets\/[\w-]+\.css)">/);
  if (!js || !css) throw new Error('Unexpected Stage UI');
  const script = await read('ui/dist/' + js[1]);
  const style = await read('ui/dist/' + css[1]);
  const digest = async (text: string) => 'sha256-' + btoa(String.fromCharCode(...await sha256(new TextEncoder().encode(text))));
  if (await digest(script) !== stageScriptHash) throw new Error('Unexpected Stage script');
  // Inline the exact web assets under hash-only CSP in an opaque document.
  // No desktop entry, plugin URL, user data or arbitrary script can run here.
  const policy = `default-src 'none'; base-uri 'none'; form-action 'none'; connect-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src '${await digest(bridge)}' '${stageScriptHash}'`;
  return html.replace(/<meta\s+http-equiv="Content-Security-Policy"[^>]+>/, () => `<meta http-equiv="Content-Security-Policy" content="${policy}">`)
    .replace(css[0], () => `<style>${style}</style>`)
    .replace(js[0], () => `<script>${bridge}</script><script type="module">${script}</script>`);
}
