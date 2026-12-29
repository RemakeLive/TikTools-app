import { connectOverlay, localSource } from '@tiktools/overlay-sdk';
import { fromAction, parseSettings, type AlertSettings } from '@tiktools/stage-alerts';
import { appearance } from '@/web-app/stage-appearance.ts';
import { stageSignal, triggers } from '@/web-app/stage-live.ts';
import { createStagePreview } from '@/web-app/stage-preview.ts';
import { captionProject } from '@/web-app/stage-target.ts';
import { readStageLines } from './stage-local-lines.ts';

// Desktop actions provide their own text and exact duration in milliseconds.
// Do not interpolate the text a second time or round to a web timing preset.
async function receiveActions(node: HTMLElement, settings: AlertSettings, options: RequestInit) {
  const stream = await fetch('/actions', options);
  if (!stream.ok || !stream.body) return;
  const preview = createStagePreview(node);
  const caption = captionProject.test(settings.document);
  document.body.dataset.state = 'connected';
  try {
    await readStageLines(stream.body.pipeThrough(new TextDecoderStream()), frame => {
      const alert = fromAction(settings, frame);
      if (!alert || options.signal?.aborted) return;
      preview.play(alert, caption, preview.clear);
    }, 8192);
  } finally {
    preview.clear();
    document.body.dataset.state = 'disconnected';
  }
}

// This entry is built only in memory by stage-local.ts, never into the hosted app.
async function openPlayer() {
  if (window !== parent && !document.documentElement.hasAttribute('data-embed')) return;
  if (location.hostname !== '127.0.0.1' || location.protocol !== 'http:') return;
  const key = new URLSearchParams(location.hash.slice(1)).get('key');
  if (!key || !/^[a-f0-9]{64}$/.test(key)) return;
  const session = new AbortController();
  window.addEventListener('pagehide', () => session.abort(), { once: true });
  const options: RequestInit = {
    headers: { Authorization: 'Bearer ' + key }, credentials: 'omit', redirect: 'error', signal: session.signal,
  };
  const response = await fetch('/settings', options);
  if (!response.ok) return;
  const config = await response.json();
  const settings = parseSettings(config.settings);
  const node = document.querySelector('main');
  if (!node || !settings || session.signal.aborted) return;
  if (config.trigger === 'actions') return receiveActions(node, settings, options);
  const trigger = triggers.find(id => id === config.trigger);
  if (!trigger) return;
  const preview = createStagePreview(node);
  const source = localSource(config.origin + '/#key=' + key, state => {
    document.body.dataset.state = state;
    if (state !== 'connected') preview.clear();
  });
  const stop = connectOverlay(source, event => {
    const signal = stageSignal(settings, trigger, event);
    if (signal) preview.show(signal.text, trigger, appearance(settings, trigger), preview.clear);
  });
  session.signal.addEventListener('abort', () => {
    stop();
    preview.clear();
  }, { once: true });
}

void openPlayer().catch(() => { document.body.dataset.state = 'unavailable'; });
