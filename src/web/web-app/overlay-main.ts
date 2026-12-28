import { defaults, restoreStageDocument } from '@tiktools/stage-alerts';
import { appearance } from './stage-appearance.ts';
import { connectOverlayPlayer } from './api/overlay-player.ts';
import { createStagePreview } from './stage-preview.ts';

const params = new URLSearchParams(location.hash.slice(1));
const token = params.get('token') ?? '';
const relay = params.get('relay') ?? '';
const node = document.createElement('div');
node.className = 'overlay-alert';
const preview = createStagePreview(node);
const lifecycle = new AbortController();

function outputState(ready: boolean, playing = false) {
  if (parent !== window) parent.postMessage({ type: 'stage-alerts:output', ready, playing }, location.origin);
}

async function boot(): Promise<void> {
  if (!token || !relay) return;
  let settings = defaults();
  const handle = await connectOverlayPlayer(token, relay, (alert) => {
    if (lifecycle.signal.aborted) return;
    if (alert.type === 'ready' || alert.type === 'stop') {
      const ready = alert.type === 'ready';
      outputState(ready);
      document.body.dataset.ready = String(ready);
      if (ready) return;
    }
    if (alert.type === 'stop' || !alert.text) return preview.clear();
    if (!node.isConnected) document.body.append(node);
    preview.show(alert.text, alert.name, appearance(settings, alert.name), () => {
      preview.clear();
      outputState(true);
    });
    node.firstElementChild?.setAttribute('data-overlay-alert', 'true');
    outputState(true, Boolean(node.firstElementChild));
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
  preview.clear();
}, { once: true });
void boot().catch(() => document.body.replaceChildren());
