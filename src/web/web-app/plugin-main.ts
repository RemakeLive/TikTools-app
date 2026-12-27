import { stagePreview } from './stage-preview.ts';
let clearPreview: (() => void) | undefined;
const alertNode = document.getElementById('plugin-alert');

window.addEventListener('message', (event) => {
  if (event.source !== parent) return;
  const data = event.data;
  if (!data || typeof data !== 'object' || data.type !== 'stage-alerts:preview') return;
  if (!alertNode) return;
  clearPreview?.();
  if (typeof data.text === 'string') clearPreview = stagePreview(alertNode, data.text, data.signal, data.style);
});

parent.postMessage({ type: 'stage-alerts:ready' }, '*');

try {
  void localStorage.getItem('probe');
  document.body.dataset.storage = 'available';
} catch {
  document.body.dataset.storage = 'blocked';
}
