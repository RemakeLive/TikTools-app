import { defaults, restoreStageDocument } from '@tiktools/stage-alerts';
import { appearance } from './stage-appearance.ts';
import { connectOverlayPlayer } from './api/overlay-player.ts';
import { stagePreview } from './stage-preview.ts';

const params = new URLSearchParams(location.hash.slice(1));
const token = params.get('token') ?? '';
const relay = params.get('relay') ?? '';
let clear: (() => void) | undefined;
const lifecycle = new AbortController();

async function boot(): Promise<void> {
  if (!token || !relay) return;
  let settings = defaults();
  const handle = await connectOverlayPlayer(token, relay, (alert) => {
    if (lifecycle.signal.aborted) return;
    if (alert.type === 'ready' || alert.type === 'stop') {
      const ready = alert.type === 'ready';
      if (parent !== window) parent.postMessage({ type: 'stage-alerts:output', ready }, location.origin);
      document.body.dataset.ready = String(ready);
      if (ready) return;
    }
    clear?.();
    document.body.replaceChildren();
    if (alert.type === 'stop' || !alert.text) return;
    const node = document.createElement('div');
    node.className = 'overlay-alert';
    document.body.append(node);
    clear = stagePreview(node, alert.text, alert.name, appearance(settings, alert.name));
    node.firstElementChild?.setAttribute('data-overlay-alert', 'true');
  }, lifecycle.signal, document => {
    settings = defaults();
    if (typeof document.local_id !== 'string') return;
    try {
      settings = restoreStageDocument(document, document.local_id);
    } catch {
      // Existing browser sources can still show plain alerts from the legacy relay.
    }
  });
  if (lifecycle.signal.aborted) handle?.close();
  else window.addEventListener('pagehide', () => handle?.close(), { once: true });
}

window.addEventListener('pagehide', () => {
  lifecycle.abort();
  clear?.();
}, { once: true });
void boot().catch(() => document.body.replaceChildren());
