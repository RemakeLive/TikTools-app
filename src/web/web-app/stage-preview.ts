import { defaults, fromAction, playStage } from '@tiktools/stage-alerts';

/** Both surfaces use the published plugin. Only display text crosses the sandbox. */
export function stagePreview(node: HTMLElement, text: string): () => void {
  const settings = defaults();
  const alert = fromAction(settings, {
    document: settings.document, kind: 'gift', eventId: crypto.randomUUID(), text, durationMs: 5000,
  });
  if (!alert) return () => undefined;
  node.hidden = false;
  node.textContent = text;
  const stop = playStage(node, alert);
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
