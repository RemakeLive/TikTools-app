import { createStagePreview } from './stage-preview.ts';
const alertNode = document.getElementById('plugin-alert');
const preview = alertNode && createStagePreview(alertNode);
let draft: { text: string; signal: unknown; style: unknown } | undefined;

function showDraft() {
  if (draft) preview?.show(draft.text, draft.signal, draft.style);
  else preview?.clear();
}

window.addEventListener('message', (event) => {
  if (event.source !== parent) return;
  const data = event.data;
  if (!data || typeof data !== 'object' || data.type !== 'stage-alerts:preview') return;
  if (data.play === true && typeof data.text === 'string') {
    preview?.show(data.text, data.signal, data.style, showDraft);
    return;
  }
  draft = typeof data.text === 'string' ? data : undefined;
  showDraft();
});

parent.postMessage({ type: 'stage-alerts:ready' }, '*');

try {
  void localStorage.getItem('probe');
  document.body.dataset.storage = 'available';
} catch {
  document.body.dataset.storage = 'blocked';
}
