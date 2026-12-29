import { defaults, type AlertSettings } from '@tiktools/stage-alerts';
import { readStageSettings } from './stage-document.ts';
import { captionProject } from './stage-target.ts';
import { defaultTrigger, triggers, type Trigger } from './stage-live.ts';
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
  // Only the same-origin Studio monitor needs status. External hosts just render the page.
  if (window.frameElement) parent.postMessage({ type: 'stage-alerts:output', ready, playing }, location.origin);
}

async function boot(): Promise<void> {
  if (!token || !relay) return;
  let settings: AlertSettings | undefined;
  let fallback: Trigger = 'gift';
  const handle = await connectOverlayPlayer(token, relay, (alert) => {
    if (lifecycle.signal.aborted) return;
    if (alert.type === 'ready' || alert.type === 'stop') {
      const ready = alert.type === 'ready';
      outputState(ready);
      document.body.dataset.ready = String(ready);
      if (ready) return;
    }
    if (alert.type === 'stop') return preview.clear();
    const name = alert.name ?? fallback;
    if (!alert.text || !settings || (captionProject.test(settings.document) && !triggers.some(kind => kind === name))) {
      preview.clear();
      return outputState(true);
    }
    if (!node.isConnected) document.body.append(node);
    preview.show(alert.text, name, appearance(settings, name), () => {
      preview.clear();
      outputState(true);
    });
    node.firstElementChild?.setAttribute('data-overlay-alert', 'true');
    outputState(true, Boolean(node.firstElementChild));
  }, lifecycle.signal, document => {
    settings = defaults();
    fallback = defaultTrigger(document.stage);
    if (typeof document.local_id !== 'string') return;
    const saved = readStageSettings(document, document.local_id);
    // Unknown legacy sources previously displayed plain alerts. A malformed
    // caption, however, must never switch to a different layout.
    if (saved || captionProject.test(document.local_id)) settings = saved;
  });
  if (lifecycle.signal.aborted) handle?.close();
  else window.addEventListener('pagehide', () => handle?.close(), { once: true });
}

window.addEventListener('pagehide', () => {
  lifecycle.abort();
  preview.clear();
}, { once: true });
void boot().catch(() => document.body.replaceChildren());
