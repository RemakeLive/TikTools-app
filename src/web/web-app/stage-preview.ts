import { defaults, fromAction, playStage } from '@tiktools/stage-alerts';

// Only the embedding parent can change the local preview preference.
window.addEventListener('message', event => {
  if (parent === window || event.source !== parent || event.data?.type !== 'stage-alerts:motion') return;
  document.documentElement.toggleAttribute('data-reduced-motion', event.data.reduced === true);
});

/** Both surfaces use the published plugin. */
export function stagePreview(node: HTMLElement, text: string): () => void {
  const settings = defaults();
  const alert = fromAction(settings, {
    document: settings.document, kind: 'gift', eventId: crypto.randomUUID(), text, durationMs: 5000,
  });
  if (!alert) return () => undefined;
  node.hidden = false;
  node.textContent = text;
  const stop = playStage(node, alert, document.documentElement.hasAttribute('data-reduced-motion'));
  const hide = () => {
    stop();
    node.hidden = true;
    node.textContent = '';
  };
  const timer = window.setTimeout(hide, alert.durationMs);
  return () => {
    clearTimeout(timer);
    hide();
  };
}
